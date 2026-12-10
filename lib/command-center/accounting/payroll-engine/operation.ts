import {createHash} from "node:crypto";
import {requireCents} from "./money";
import type {LedgerEvent,Totals} from "./ytd-ledger";
import type {ShadowInput} from "./contributions";
import type {TaxProfile} from "./regular-tax";
import {calculateRegularTaxShadow} from "./regular-tax";
export const deductionKeys=["incomeTaxCents","cppCents","cpp2Cents","eiCents","employerCppCents","employerCpp2Cents","employerEiCents"] as const;
export const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function stableUuid(hex:string){return hex.slice(0,8)+"-"+hex.slice(8,12)+"-4"+hex.slice(13,16)+"-8"+hex.slice(17,20)+"-"+hex.slice(20,32);}
export function prepareRegularCalculation(i:ShadowInput,p:TaxProfile,worker:string,month:string,version:number,sourceHash:string,priorRecorded:number){
 if(i.frequency!=="monthly"||i.cppStatus!=="subject"||i.eiStatus!=="subject"||!Number.isSafeInteger(version)||version<1||!Number.isSafeInteger(priorRecorded)||priorRecorded<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!(/^[0-9a-f]{64}$/).test(sourceHash))throw Error("ordinary_standard_pay_required");
 const result=calculateRegularTaxShadow(i,p);
 const amounts:Totals={grossCents:i.grossCents,pensionableCents:i.grossCents,insurableCents:i.grossCents,cppCents:result.cppCents,cpp2Cents:result.cpp2Cents,eiCents:result.eiCents,employerCppCents:result.employerCppCents,employerCpp2Cents:result.employerCpp2Cents,employerEiCents:result.employerEiCents,incomeTaxCents:result.incomeTaxCents};
 const eventId=stableUuid(digest(["regular-pay-v1",worker,month]));
 const calculationHash=digest([worker,month,version,sourceHash,result.rateSetId,i.payDate,i.grossCents,i.cppStatus,i.eiStatus,p.year,p.reference,p.federalMode,p.federalClaimCents,p.ontarioMode,p.ontarioClaimCents,p.disabledDependants,p.dependantsUnder19,p.additionalTaxCents,...Object.values(amounts)]);
 const event:Omit<LedgerEvent,"sequence">={id:eventId,workerId:worker,year:i.ytd.year,key:"regular-pay:"+month,sourceHash:calculationHash,payDate:i.payDate,kind:"PAY",periodKey:month,reversalOf:null,payCount:1,amounts};
 return {result,event,calculationHash,version,pdocRequired:priorRecorded<3,priorRecorded};
}
export function checkPdoc(required:boolean,amounts:Totals,comparison:unknown){
 if(!required&&comparison==null)return null;
 const c=comparison as {reference?:string;reviewed?:boolean;amounts?:Record<string,unknown>}|null;
 if(!c||c.reviewed!==true||typeof c.reference!=="string"||c.reference.trim().length<3||c.reference.length>200||!c.amounts||Object.keys(c.amounts).length!==deductionKeys.length)throw Error("pdoc_comparison_required");
 for(const k of deductionKeys)if(requireCents(c.amounts[k])!==amounts[k])throw Error("pdoc_amount_mismatch");
 return {reference:c.reference.trim(),reviewed:true,amounts:Object.fromEntries(deductionKeys.map(k=>[k,c.amounts![k]]))};
}
