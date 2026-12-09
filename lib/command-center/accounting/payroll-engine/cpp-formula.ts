import {Q} from "./rational";
import {requireCents} from "./money";
import type {ContributionRateSet} from "./rates";
// T4127 C/C2 formulas; the caller supplies documented CPP-eligible months.
// No automatic determination of age, disability, election or proration.
export function calculateCppFormula(r:ContributionRateSet,periods:number,months:number,pensionable:number,priorPensionable:number,priorCpp:number,priorCpp2:number){
 if(![12,24,26,27,52,53].includes(periods)||!Number.isInteger(months)||months<0||months>12)throw Error("invalid_cpp_period");
 [pensionable,priorPensionable,priorCpp,priorCpp2].forEach(requireCents);
 const q=Q.of,cap=q(r.cppMax).mul(months,12),cap2=q(r.cpp2Max).mul(months,12),ympe=q(r.ympe).mul(months,12);
 if(q(priorCpp).cmp(cap)>0||q(priorCpp2).cmp(cap2)>0||months===0&&(pensionable!==0||priorPensionable!==0))throw Error("invalid_cpp_history");
 const periodExemptionCents=Math.floor(r.basicExemption/periods);
 const cpp=q(Math.max(0,pensionable-periodExemptionCents)).mul(r.cppBasePpm+r.cppAdditionalPpm,1000000).min(cap.sub(q(priorCpp))).nonnegative().cents();
 const w=q(priorPensionable).max(ympe);
 const cpp2=q(priorPensionable).add(q(pensionable)).sub(w).mul(r.cpp2Ppm,1000000).min(cap2.sub(q(priorCpp2))).nonnegative().cents();
 return {cppCents:cpp,cpp2Cents:cpp2,periodExemptionCents};
}
