import {Q} from "./rational";
import {requireCents} from "./money";
// T4127 published example F5 allocation. Only applies where regular + bonus
// are subject to the same CPP treatment; caller must verify that condition.
// No claim that this is the entire non-periodic withholding engine.
export function allocateEnhancedCpp(f5:Q,regularCents:number,bonusCents:number){
 const i=requireCents(regularCents),b=requireCents(bonusCents);
 if(i+b===0||f5.cmp(Q.of(0))<0)throw Error("invalid_bonus_allocation");
 const a=f5.mul(i,i+b),nonperiodic=f5.sub(a);
 return {regular:a,nonperiodic,regularCents:a.cents(),nonperiodicCents:nonperiodic.cents()};
}
// Research-transcribed Option 1 annualization inputs for a regular bonus method.
// Explicit previous non-periodic net taxable amounts prevent silent zero YTD.
// This returns annualized amounts only: the threshold rule, special cases,
// and full federal + Ontario bonus calculation remain gated.
export function bonusAnnualization(x:{payPeriods:number;regularNetTaxable:Q;currentBonusNetTaxable:Q;priorBonusNetTaxable:Q;annualAuthorizedDeductions:Q}){
 if(![12,24,26,27,52,53].includes(x.payPeriods))throw Error("invalid_pay_periods");
 for(const a of [x.regularNetTaxable,x.currentBonusNetTaxable,x.priorBonusNetTaxable,x.annualAuthorizedDeductions])if(a.cmp(Q.of(0))<0)throw Error("invalid_bonus_input");
 const base=x.regularNetTaxable.mul(x.payPeriods).sub(x.annualAuthorizedDeductions).add(x.priorBonusNetTaxable);
 return {withoutBonus:base.nonnegative(),withBonus:base.add(x.currentBonusNetTaxable).nonnegative(),canFinalize:false as const,blocker:"complete_nonperiodic_tax_validation_required"};
}
