import {Q} from "./rational";
import {requireCents} from "./money";
import {selectContributionRates} from "./rates";
import {TAX_RATES,type TaxRates} from "./tax-rates";
import {basicPersonalAmount,bracketTaxExact,ontarioPremium} from "./regular-tax";
import {bonusAnnualization,allocateEnhancedCpp} from "./bonus-primitives";
// Research-transcribed regular-method annual differential. A caller must supply
// separately reviewed annual credits for each annual projection; no inference
// of the T4127 low-income threshold, prior bonus F5B, or YTD bonus method.
export type ReviewedAnnualCredits={federalMode:"basic"|"explicit";federalClaimCents:number;ontarioMode:"basic"|"explicit";ontarioClaimCents:number;baseCppCreditCents:number;eiCreditCents:number;employmentCreditCents:number;eligibleDependants:number};
function annual(a:Q,c:ReviewedAnnualCredits,r:TaxRates,eiMax:number){
 if(!c||!["basic","explicit"].includes(c.federalMode)||!["basic","explicit"].includes(c.ontarioMode)||!Number.isSafeInteger(c.eligibleDependants)||c.eligibleDependants<0||c.eligibleDependants>60)throw Error("invalid_bonus_credits");
 const f=requireCents(c.federalClaimCents),on=requireCents(c.ontarioClaimCents),cpp=requireCents(c.baseCppCreditCents),ei=requireCents(c.eiCreditCents),cea=requireCents(c.employmentCreditCents);
 if(c.federalMode==="basic"&&f!==0||c.ontarioMode==="basic"&&on!==0||cpp>r.cppBaseMax||ei>eiMax||cea>r.cea)throw Error("invalid_bonus_credits");
 const tc=c.federalMode==="basic"?basicPersonalAmount(a,r):Q.of(f);
 const tcp=c.ontarioMode==="basic"?Q.of(r.ontarioBpa):Q.of(on);
 const federal=bracketTaxExact(a,r.federal).sub(tc.add(Q.of(cpp+ei+cea)).mul(140000,1000000)).nonnegative();
 const basic=bracketTaxExact(a,r.ontario).sub(tcp.add(Q.of(cpp+ei)).mul(50500,1000000)).nonnegative();
 const surtax=basic.sub(Q.of(r.surtax1)).nonnegative().mul(20,100).add(basic.sub(Q.of(r.surtax2)).nonnegative().mul(36,100));
 const before=basic.add(surtax),reduction=before.min(Q.of(r.reductionBase+r.dependentReduction*c.eligibleDependants).mul(2).sub(before).nonnegative());
 const ontario=before.add(ontarioPremium(a)).sub(reduction).nonnegative();
 return {federal,ontario};
}
export function calculateBonusDifferentialProjection(x:{payDate:string;regularMethodReviewed:true;creditsReviewed:true;lowIncomeRuleExcluded:true;payPeriods:number;regularCents:number;bonusCents:number;enhancedCppTotalCents:number;priorNetBonusCents:number;regularOtherDeductionsCents:number;currentBonusOtherDeductionsCents:number;annualAuthorizedDeductionsCents:number;withoutBonusCredits:ReviewedAnnualCredits;withBonusCredits:ReviewedAnnualCredits}){
 if(!x||x.regularMethodReviewed!==true||x.creditsReviewed!==true||x.lowIncomeRuleExcluded!==true)throw Error("reviewed_bonus_scope_required");
 const r=selectContributionRates(x.payDate),t=TAX_RATES[r.year];
 const i=requireCents(x.regularCents),b=requireCents(x.bonusCents);
 if(!i||!b)throw Error("positive_regular_and_bonus_required");
 const f5=requireCents(x.enhancedCppTotalCents);
 if(f5>i+b)throw Error("invalid_bonus_allocation");
 const a=allocateEnhancedCpp(Q.of(f5),i,b);
 const regular=Q.of(i).sub(a.regular).sub(Q.of(requireCents(x.regularOtherDeductionsCents)));
 const current=Q.of(b).sub(a.nonperiodic).sub(Q.of(requireCents(x.currentBonusOtherDeductionsCents)));
 const projection=bonusAnnualization({payPeriods:x.payPeriods,regularNetTaxable:regular,currentBonusNetTaxable:current,priorBonusNetTaxable:Q.of(requireCents(x.priorNetBonusCents)),annualAuthorizedDeductions:Q.of(requireCents(x.annualAuthorizedDeductionsCents))});
 // Fail closed near the report's incompletely specified $5,000 rule. This is
 // deliberately not a claim to implement the statutory boundary.
 if(projection.withoutBonus.cmp(Q.of(500000))<=0)throw Error("bonus_low_income_rule_unvalidated");
 const before=annual(projection.withoutBonus,x.withoutBonusCredits,t,r.eiMax),after=annual(projection.withBonus,x.withBonusCredits,t,r.eiMax);
 const federal=after.federal.sub(before.federal),ontario=after.ontario.sub(before.ontario);
 const total=federal.add(ontario).nonnegative().cents();
 return {calculation:"NONPERIODIC_ANNUAL_DIFFERENTIAL_PROJECTION" as const,verification:"RESEARCH_ONLY_NOT_PDOC_VERIFIED" as const,canFinalize:false as const,bonusIncomeTaxCents:total,
 federalDelta: federal.trace(),ontarioDelta:ontario.trace(),annualBefore:projection.withoutBonus.trace(),annualAfter:projection.withBonus.trace(),f5Regular:a.regular.trace(),f5Bonus:a.nonperiodic.trace(),
 blockers:["official_nonperiodic_credit_and_threshold_rules_required","official_pdoc_bonus_retro_fixtures_required","no_automatic_payroll_issuance"]};
}
