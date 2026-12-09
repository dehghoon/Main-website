import {addMoney,requireCents,multiplyRate,roundRatio,safeNumber} from "./money";
import {selectContributionRates,validDate,type ContributionRateSet} from "./rates";
export type Frequency="weekly"|"weekly53"|"biweekly"|"biweekly27"|"semimonthly"|"monthly";
const periods:Record<Frequency,number>={weekly:52,weekly53:53,biweekly:26,biweekly27:27,semimonthly:24,monthly:12};
export function payPeriods(f:Frequency){if(!Object.prototype.hasOwnProperty.call(periods,f))throw Error("unsupported_frequency");return periods[f];}
export type YtdState={
 year:number;payCount:number;lastPayDate:string|null;
 grossCents:number;pensionableCents:number;insurableCents:number;
 cppCents:number;cpp2Cents:number;eiCents:number;employerCppCents:number;employerCpp2Cents:number;employerEiCents:number;
};
export const ytdMoneyKeys=["grossCents","pensionableCents","insurableCents","cppCents","cpp2Cents","eiCents","employerCppCents","employerCpp2Cents","employerEiCents"] as const;
export type ContributionStatus="subject"|"exempt";
export type ShadowInput={
 payDate:string;frequency:Frequency;grossCents:number;province:"ON";
 cppStatus:ContributionStatus;eiStatus:ContributionStatus;
 exemptionReference:string;historyReference:string;historyReviewed:true;
 regularCashOnly:true;fullYearEligibility:true;standardEmployerEi:true;ytd:YtdState;
};
export function zeroYtd(year:number):YtdState{
 return {year,payCount:0,lastPayDate:null,grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0};
}
function ref(s:unknown){return typeof s==="string"&&s.trim().length>=3&&s.length<=200;}
export function validateYtd(y:YtdState,r:ContributionRateSet,payDate:string,p:number){
 if(!y||y.year!==r.year||!Number.isSafeInteger(y.payCount)||y.payCount<0||y.payCount>=p)throw Error("invalid_ytd_period");
 for(const key of ytdMoneyKeys)requireCents(y[key]);
 if(y.payCount===0){if(y.lastPayDate!==null||ytdMoneyKeys.some(k=>y[k]!==0))throw Error("inconsistent_zero_ytd");}
 else if(!validDate(y.lastPayDate)||!y.lastPayDate.startsWith(String(y.year)+"-")||y.lastPayDate>=payDate)throw Error("invalid_ytd_date");
 if(y.pensionableCents>y.grossCents||y.insurableCents>y.grossCents||y.cppCents>r.cppMax||y.cpp2Cents>r.cpp2Max||y.eiCents>r.eiMax||y.employerEiCents>r.employerEiMax||y.employerCppCents!==y.cppCents||y.employerCpp2Cents!==y.cpp2Cents)throw Error("inconsistent_ytd");
 if(y.pensionableCents<=r.ympe&&y.cpp2Cents!==0)throw Error("inconsistent_cpp2_ytd");
 if(y.pensionableCents===0&&(y.cppCents!==0||y.cpp2Cents!==0))throw Error("inconsistent_cpp_ytd");
 if(y.insurableCents===0&&(y.eiCents!==0||y.employerEiCents!==0))throw Error("inconsistent_ei_ytd");
}
// Narrow, explicit regular-pay scope. No implicit zero history, no proration,
// bonuses, taxable benefits, nonstandard EI, or changing CPP eligibility.
export function calculateRegularContributionShadow(i:ShadowInput){
 if(!i||i.province!=="ON"||i.regularCashOnly!==true||i.fullYearEligibility!==true||i.standardEmployerEi!==true||i.historyReviewed!==true||!ref(i.historyReference)||!["subject","exempt"].includes(i.cppStatus)||!["subject","exempt"].includes(i.eiStatus))throw Error("unsupported_or_unreviewed_payroll");
 if((i.cppStatus==="exempt"||i.eiStatus==="exempt")&&!ref(i.exemptionReference))throw Error("exemption_reference_required");
 const p=payPeriods(i.frequency);
 const r=selectContributionRates(i.payDate),gross=requireCents(i.grossCents),y=i.ytd;
 if(gross===0)throw Error("zero_regular_pay");
 validateYtd(y,r,i.payDate,p);
 if(i.cppStatus==="exempt"&&(y.pensionableCents||y.cppCents||y.cpp2Cents)||i.eiStatus==="exempt"&&(y.insurableCents||y.eiCents||y.employerEiCents))throw Error("eligibility_changed_or_history_inconsistent");
 const pensionable=i.cppStatus==="subject"?gross:0,insurable=i.eiStatus==="subject"?gross:0;
 // CRA period exemption truncates to cents, not nearest-cent rounding.
 const exemption=Math.floor(r.basicExemption/p);
 const cpp=Math.min(r.cppMax-y.cppCents,multiplyRate(Math.max(0,pensionable-exemption),r.cppBasePpm+r.cppAdditionalPpm));
 // CPP2 applies only to the portion of THIS pay crossing the annual second band.
 const band=(earnings:number)=>Math.max(0,Math.min(earnings,r.yampe)-r.ympe);
 const cumulative=addMoney(y.pensionableCents,pensionable);
 const cpp2=Math.min(r.cpp2Max-y.cpp2Cents,multiplyRate(band(cumulative)-band(y.pensionableCents),r.cpp2Ppm));
 const ei=Math.min(r.eiMax-y.eiCents,multiplyRate(insurable,r.eiPpm));
 const employerEi=Math.min(r.employerEiMax-y.employerEiCents,safeNumber(roundRatio(BigInt(ei)*BigInt(14),BigInt(10))));
 const employerCpp=cpp,employerCpp2=cpp2;
 const employeeContributions=addMoney(cpp,cpp2,ei);
 if(employeeContributions>gross)throw Error("contributions_exceed_gross");
 const nextYtd:YtdState={year:r.year,payCount:y.payCount+1,lastPayDate:i.payDate,grossCents:addMoney(y.grossCents,gross),pensionableCents:cumulative,insurableCents:addMoney(y.insurableCents,insurable),cppCents:addMoney(y.cppCents,cpp),cpp2Cents:addMoney(y.cpp2Cents,cpp2),eiCents:addMoney(y.eiCents,ei),employerCppCents:addMoney(y.employerCppCents,employerCpp),employerCpp2Cents:addMoney(y.employerCpp2Cents,employerCpp2),employerEiCents:addMoney(y.employerEiCents,employerEi)};
 return {status:"shadow_only" as const,rateSetId:r.id,edition:r.edition,source:r.source,payDate:i.payDate,grossCents:gross,periodExemptionCents:exemption,cppCents:cpp,cpp2Cents:cpp2,eiCents:ei,employerCppCents:employerCpp,employerCpp2Cents:employerCpp2,employerEiCents:employerEi,employeeContributionsCents:employeeContributions,employerContributionsCents:addMoney(employerCpp,employerCpp2,employerEi),incomeTaxCents:null,netPayCents:null,craRemittanceCents:null,nextYtd,canFinalize:false as const,blockers:["reviewed_tax_profile_for_income_tax_required","verified_employee_tax_profile_required","official_pdoc_golden_cases_required","authoritative_ytd_ledger_required"]};
}
