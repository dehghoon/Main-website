import {Q} from "./rational";
import {requireCents,addMoney} from "./money";
import {selectContributionRates} from "./rates";
import {TAX_RATES,type Band,type TaxRates} from "./tax-rates";
import {calculateRegularContributionShadow,payPeriods,type ShadowInput} from "./contributions";
// Deliberately constrained Option 1: ordinary cash pay, standard eligibility,
// no RPP, union dues, authorized deductions, labour credits, commission,
// claim-code E, bonus, retro, or other special earnings. Explicit claim totals
// or basic-only claims; no default TD1. Review is not independent verification.
export type TaxProfile={
 year:number;reviewed:true;reference:string;ordinaryOption1Only:true;
 federalMode:"basic"|"explicit";federalClaimCents:number;
 ontarioMode:"basic"|"explicit";ontarioClaimCents:number;
 disabledDependants:number;dependantsUnder19:number;additionalTaxCents:number;
};
const q=Q.of;
function checkedCount(n:unknown):number{if(typeof n!=="number"||!Number.isInteger(n)||n<0||n>30)throw Error("invalid_dependent_count");return n;}
export function basicPersonalAmount(annual:Q,r:TaxRates):Q{
 if(annual.cmp(q(r.bpaFrom))<=0)return q(r.bpaMax);
 if(annual.cmp(q(r.bpaTo))>=0)return q(r.bpaMin);
 return q(r.bpaMax).sub(annual.sub(q(r.bpaFrom)).mul(r.bpaMax-r.bpaMin,r.bpaTo-r.bpaFrom));
}
export function bracketTaxExact(a:Q,bands:readonly Band[]):Q{
 // Table 8: upper bound inclusive, following bracket begins above boundary.
 let b=bands[0];for(const band of bands){if(a.cmp(q(band[0]))>0)b=band;}
 return a.mul(b[1],1000000).sub(q(b[2])).nonnegative();
}
export function ontarioPremium(a:Q):Q{
 const rows=[[2000000,0,30000,60000],[3600000,30000,45000,60000],[4800000,45000,60000,250000],[7200000,60000,75000,250000],[20000000,75000,90000,250000]] as const;
 if(a.cmp(q(rows[0][0]))<=0)return q(0);
 let b=rows[0] as (typeof rows)[number];for(const row of rows){if(a.cmp(q(row[0]))>0)b=row;}
 return q(b[1]).add(a.sub(q(b[0])).mul(b[3],1000000)).min(q(b[2]));
}
export function enhancedCpp(cpp:number,cpp2:number,basePpm:number,additionalPpm:number):Q{
 requireCents(cpp);requireCents(cpp2);
 return q(cpp).mul(additionalPpm,basePpm+additionalPpm).add(q(cpp2));
}
export function calculateRegularTaxShadow(i:ShadowInput,profile:TaxProfile){
 const contribution=calculateRegularContributionShadow(i),r=selectContributionRates(i.payDate),t=TAX_RATES[r.year],p=payPeriods(i.frequency);
 if(!profile||profile.year!==r.year||profile.reviewed!==true||profile.ordinaryOption1Only!==true||typeof profile.reference!=="string"||profile.reference.trim().length<3||profile.reference.length>200||!["basic","explicit"].includes(profile.federalMode)||!["basic","explicit"].includes(profile.ontarioMode))throw Error("reviewed_tax_profile_required");
 const fedClaim=requireCents(profile.federalClaimCents),onClaim=requireCents(profile.ontarioClaimCents),extra=requireCents(profile.additionalTaxCents);
 if((profile.federalMode==="basic"&&fedClaim!==0)||(profile.ontarioMode==="basic"&&onClaim!==0))throw Error("ambiguous_tax_claim");
 const dependants=checkedCount(profile.disabledDependants)+checkedCount(profile.dependantsUnder19);
 const f5=enhancedCpp(contribution.cppCents,contribution.cpp2Cents,r.cppBasePpm,r.cppAdditionalPpm);
 const a=q(i.grossCents).sub(f5).mul(p).nonnegative(); // A; F, F2, U1, HD, F1 excluded explicitly
 const tc=profile.federalMode==="basic"?basicPersonalAmount(a,t):q(fedClaim);
 const tcp=profile.ontarioMode==="basic"?q(t.ontarioBpa):q(onClaim);
 // T4127 K2 and K2P: annualized base CPP and EI credit caps.
 // Once cap is actually reached, do not lower credit on the cap-reaching
 // or later cheques. This follows the supplemental report's CRA note.
 const baseCpp=contribution.nextYtd.cppCents===r.cppMax&&i.cppStatus==="subject"
  ?q(t.cppBaseMax):q(contribution.cppCents).mul(p).mul(r.cppBasePpm,r.cppBasePpm+r.cppAdditionalPpm).min(q(t.cppBaseMax));
 const ei=contribution.nextYtd.eiCents===r.eiMax&&i.eiStatus==="subject"
  ?q(r.eiMax):q(contribution.eiCents).mul(p).min(q(r.eiMax));
 const cea=q(i.grossCents).mul(p).min(q(t.cea));
 const federalAnnual=bracketTaxExact(a,t.federal).sub(tc.add(baseCpp).add(ei).add(cea).mul(140000,1000000)).nonnegative();
 const basicOntario=bracketTaxExact(a,t.ontario).sub(tcp.add(baseCpp).add(ei).mul(50500,1000000)).nonnegative();
 const surtax=basicOntario.sub(q(t.surtax1)).nonnegative().mul(20,100).add(basicOntario.sub(q(t.surtax2)).nonnegative().mul(36,100));
 const beforeReduction=basicOntario.add(surtax);
 const reduction=beforeReduction.min(q(t.reductionBase+t.dependentReduction*dependants).mul(2).sub(beforeReduction).nonnegative());
 const premium=ontarioPremium(a);
 const ontarioAnnual=beforeReduction.add(premium).sub(reduction).nonnegative();
 const federalPeriodic=federalAnnual.mul(1,p),ontarioPeriodic=ontarioAnnual.mul(1,p);
 const incomeTax=federalPeriodic.add(ontarioPeriodic).add(q(extra)).cents();
 const net=i.grossCents-contribution.employeeContributionsCents-incomeTax;
 if(net<0)throw Error("deductions_exceed_gross");
 return {...contribution,
  calculation:"T4127_OPTION1_REGULAR_SHADOW" as const,verification:"CRA_FORMULA_DERIVED_NOT_PDOC_VERIFIED" as const,
  federalTaxCents:federalPeriodic.cents(),ontarioTaxCents:ontarioPeriodic.cents(),additionalTaxCents:extra,
  incomeTaxCents:incomeTax,netPayCents:net,craRemittanceCents:addMoney(incomeTax,contribution.employeeContributionsCents,contribution.employerContributionsCents),
  roundingDifferenceCents:incomeTax-federalPeriodic.cents()-ontarioPeriodic.cents()-extra,
  trace:{annualTaxableCents:a.trace(),enhancedCppCents:f5.trace(),federalClaimCents:tc.trace(),ontarioClaimCents:tcp.trace(),annualBaseCppCreditCents:baseCpp.trace(),annualEiCreditCents:ei.trace(),annualFederalTaxCents:federalAnnual.trace(),annualOntarioBasicTaxCents:basicOntario.trace(),annualSurtaxCents:surtax.trace(),annualOntarioReductionCents:reduction.trace(),annualOntarioPremiumCents:premium.trace()},
  blockers:["official_pdoc_golden_cases_required","authoritative_ytd_ledger_required","special_case_validation_required"]};
}
