// Research-stage T4127 building blocks, parameterized to prevent invented tax tables.
// These functions do not claim to implement the full CRA annualization formula.
// The application cannot use their output for payroll until the official rate
// tables, annualization factors and independently captured fixtures are supplied.
import {requireCents,roundRatio,safeNumber} from "./money";
const scale=BigInt(1_000_000);
export type TaxBand={lowerCents:number;ratePpm:number;constantCents:number};
export type SurtaxBand={thresholdCents:number;ratePpm:number};
export type PremiumBand={lowerCents:number;floorCents:number;capCents:number;ratePpm:number};
const rate=(n:number)=>{if(!Number.isSafeInteger(n)||n<0||n>1_000_000)throw Error("invalid_tax_rate");return BigInt(n);};
const q=(n:number)=>BigInt(requireCents(n))*scale;
function checkOrdered<T>(rows:readonly T[],key:(x:T)=>number){
 if(!rows.length||rows.some((x,i)=>{requireCents(key(x));return i>0&&key(x)<=key(rows[i-1]);}))throw Error("invalid_tax_bands");
}
const nonnegative=(n:bigint)=>n>BigInt(0)?n:BigInt(0);
const min=(a:bigint,b:bigint)=>a<b?a:b;
// Returns scaled annual tax before credits; preserves sub-cent intermediates.
export function bracketTax(income:number,bands:readonly TaxBand[]):bigint{
 requireCents(income);checkOrdered(bands,b=>b.lowerCents);
 if(bands[0].lowerCents!==0)throw Error("missing_zero_tax_band");
 for(const b of bands){rate(b.ratePpm);requireCents(b.constantCents);}
 const b=[...bands].reverse().find(x=>income>=x.lowerCents)!;
 return nonnegative(BigInt(income)*rate(b.ratePpm)-q(b.constantCents));
}
export function credit(amount:number,creditRatePpm:number){return BigInt(requireCents(amount))*rate(creditRatePpm);}
export function annualSurtax(basicTax:bigint,bands:readonly SurtaxBand[]):bigint{
 if(basicTax<BigInt(0))throw Error("invalid_basic_tax");
 checkOrdered(bands,b=>b.thresholdCents);
 return bands.reduce((sum,b)=>sum+nonnegative(basicTax-q(b.thresholdCents))*rate(b.ratePpm)/scale,BigInt(0));
}
export function annualReduction(taxWithSurtax:bigint,verifiedReductionBaseCents:number){
 if(taxWithSurtax<BigInt(0))throw Error("invalid_basic_tax");
 return min(taxWithSurtax,nonnegative(BigInt(2)*q(verifiedReductionBaseCents)-taxWithSurtax));
}
export function annualPremium(income:number,bands:readonly PremiumBand[]):bigint{
 requireCents(income);checkOrdered(bands,b=>b.lowerCents);if(bands[0].lowerCents!==0)throw Error("missing_zero_premium_band");
 for(const b of bands){requireCents(b.floorCents);requireCents(b.capCents);rate(b.ratePpm);if(b.floorCents>b.capCents)throw Error("invalid_premium_cap");}
 const b=[...bands].reverse().find(x=>income>=x.lowerCents)!;
 return min(q(b.capCents),q(b.floorCents)+BigInt(income-b.lowerCents)*rate(b.ratePpm));
}
export type AnnualTaxProjection={
 annualTaxableIncomeCents:number;federalClaimCents:number;ontarioClaimCents:number;
 annualBaseCppCreditCents:number;annualEiCreditCents:number;annualEmploymentCreditCents:number;
 federalCreditRatePpm:number;ontarioCreditRatePpm:number;ontarioReductionBaseCents:number;
 federalBands:readonly TaxBand[];ontarioBands:readonly TaxBand[];
 surtaxBands:readonly SurtaxBand[];premiumBands:readonly PremiumBand[];
};
export function projectAnnualTax(i:AnnualTaxProjection){
 const a=requireCents(i.annualTaxableIncomeCents),cpp=requireCents(i.annualBaseCppCreditCents),ei=requireCents(i.annualEiCreditCents);
 const federal=nonnegative(bracketTax(a,i.federalBands)-credit(i.federalClaimCents,i.federalCreditRatePpm)-credit(cpp,i.federalCreditRatePpm)-credit(ei,i.federalCreditRatePpm)-credit(i.annualEmploymentCreditCents,i.federalCreditRatePpm));
 const basicOntario=nonnegative(bracketTax(a,i.ontarioBands)-credit(i.ontarioClaimCents,i.ontarioCreditRatePpm)-credit(cpp,i.ontarioCreditRatePpm)-credit(ei,i.ontarioCreditRatePpm));
 const surtax=annualSurtax(basicOntario,i.surtaxBands),reduction=annualReduction(basicOntario+surtax,i.ontarioReductionBaseCents),premium=annualPremium(a,i.premiumBands);
 const ontario=basicOntario+surtax-reduction+premium;
 return {federal,ontario,total:federal+ontario,basicOntario,surtax,reduction,premium};
}
export function periodicTaxCents(annualScaled:bigint,payPeriods:number){
 if(!Number.isSafeInteger(payPeriods)||payPeriods<1||payPeriods>53)throw Error("invalid_periods");
 return safeNumber(roundRatio(annualScaled,scale*BigInt(payPeriods)));
}
export function differentialTaxCents(withBonus:bigint,withoutBonus:bigint){
 if(withBonus<BigInt(0)||withoutBonus<BigInt(0))throw Error("invalid_tax_projection");
 return safeNumber(roundRatio(nonnegative(withBonus-withoutBonus),scale));
}
