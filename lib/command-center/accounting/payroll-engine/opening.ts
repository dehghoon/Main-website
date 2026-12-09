import {createHash} from "node:crypto";
import {validateYtd,ytdMoneyKeys,type YtdState} from "./contributions";
import {selectContributionRates} from "./rates";
import {requireCents} from "./money";
import type {LedgerEvent,Totals} from "./ytd-ledger";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sha=/^[0-9a-f]{64}$/;
export const MAX_OPENING_EVIDENCE_BYTES=2*1024*1024;
export const OPENING_BUCKET="linkoteq-accounting-receipts";
export function buildOpeningEvent(workerId:string,payDate:string,ytd:YtdState,incomeTaxCents:number,evidenceHash:string,actualToday:string){
 if(!uuid.test(workerId)||!sha.test(evidenceHash))throw Error("invalid_opening_evidence");
 const r=selectContributionRates(payDate);
 validateYtd(ytd,r,payDate,12);
 if(String(r.year)+"-01-01">actualToday||(ytd.lastPayDate!==null&&ytd.lastPayDate>actualToday))throw Error("future_opening");
 const incomeTax=requireCents(incomeTaxCents);
 if(ytd.payCount===0&&incomeTax!==0||ytd.cppCents+ytd.cpp2Cents+ytd.eiCents+incomeTax>ytd.grossCents)throw Error("invalid_opening_totals");
 const amounts={...Object.fromEntries(ytdMoneyKeys.map(k=>[k,ytd[k]])),incomeTaxCents:incomeTax} as Totals;
 const hex=createHash("sha256").update("linkoteq-opening-v1:"+workerId+":"+r.year).digest("hex");
 const id=hex.slice(0,8)+"-"+hex.slice(8,12)+"-4"+hex.slice(13,16)+"-8"+hex.slice(17,20)+"-"+hex.slice(20,32);
 const event:Omit<LedgerEvent,"sequence">={id,workerId,year:r.year,key:"opening:"+r.year,sourceHash:evidenceHash,payDate:ytd.lastPayDate??r.year+"-01-01",kind:"OPENING",periodKey:null,reversalOf:null,payCount:ytd.payCount,amounts};
 return {event,objectPath:"payroll-opening/"+workerId+"/"+r.year+"/"+evidenceHash+".pdf"};
}
