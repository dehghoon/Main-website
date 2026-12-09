import {requireCents,addMoney} from "./money";
import {validDate} from "./rates";
import {zeroYtd,ytdMoneyKeys,type YtdState} from "./contributions";
// Pure ledger replay and transition planner. Storage adapter must use a DB
// transaction with a per-worker/year lock and compare expectedVersion.
// This module deliberately has no production write endpoint.
export type Totals=Omit<YtdState,"year"|"payCount"|"lastPayDate"> & {incomeTaxCents:number};
export type LedgerEvent={id:string;workerId:string;year:number;sequence:number;key:string;sourceHash:string;payDate:string;kind:"OPENING"|"PAY"|"REVERSAL";periodKey:string|null;reversalOf:string|null;payCount:number;amounts:Totals};
const moneyKeys=[...ytdMoneyKeys,"incomeTaxCents"] as const;
const safeId=(s:unknown)=>typeof s==="string"&&s.length>0&&s.length<=150;
const sha=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
function amounts(a:Totals){for(const k of moneyKeys)requireCents(a[k]);if(a.pensionableCents>a.grossCents||a.insurableCents>a.grossCents||a.cppCents+a.cpp2Cents+a.eiCents+a.incomeTaxCents>a.grossCents||a.employerCppCents!==a.cppCents||a.employerCpp2Cents!==a.cpp2Cents)throw Error("invalid_ledger_amounts");}
function fingerprint(e:LedgerEvent){return JSON.stringify([e.workerId,e.year,e.key,e.sourceHash,e.payDate,e.kind,e.periodKey,e.reversalOf,e.payCount,...moneyKeys.map(k=>e.amounts[k])]);}
function copy(e:LedgerEvent):LedgerEvent{return {...e,amounts:{...e.amounts}};}
export function replayLedger(workerId:string,year:number,events:readonly LedgerEvent[]){
 if(!safeId(workerId)||!Number.isInteger(year)||year<2026||year>9999)throw Error("invalid_ledger_identity");
 const totals:Totals={...Object.fromEntries(moneyKeys.map(k=>[k,0]))} as Totals;
 const ids=new Set<string>(),keys=new Set<string>(),active=new Map<string,LedgerEvent>(),reversed=new Set<string>();let opening:LedgerEvent|null=null,lastPayDate:string|null=null,payCount=0;
 for(const [index,e] of events.entries()){
  if(!e||e.workerId!==workerId||e.year!==year||e.sequence!==index+1||!safeId(e.id)||!safeId(e.key)||!sha(e.sourceHash)||!validDate(e.payDate)||Number(e.payDate.slice(0,4))!==year||ids.has(e.id)||keys.has(e.key)||!Number.isSafeInteger(e.payCount)||e.payCount<0)throw Error("invalid_ledger_event");
  amounts(e.amounts);
  let sign=1;
  if(e.kind==="OPENING"){
   if(index!==0||e.periodKey!==null||e.reversalOf!==null||e.payCount>53||(!e.payCount&&moneyKeys.some(k=>e.amounts[k]!==0)))throw Error("invalid_opening");
   opening=e;lastPayDate=e.payCount>0?e.payDate:null;
  }else if(e.kind==="PAY"){
   if(!opening||e.payCount!==1||!safeId(e.periodKey)||e.reversalOf!==null||active.has(e.periodKey!)||(lastPayDate!==null&&e.payDate<=lastPayDate))throw Error("duplicate_or_out_of_order_pay");
   active.set(e.periodKey!,e);lastPayDate=e.payDate;
  }else if(e.kind==="REVERSAL"){
   const target=active.get(e.periodKey??"");
   // Conservative last-active-pay reversal only; older corrections require
   // reversing/replaying subsequent pays to preserve statutory caps.
   if(!target||target.id!==e.reversalOf||reversed.has(target.id)||target.payDate!==lastPayDate||e.payDate!==target.payDate||e.payCount!==1||moneyKeys.some(k=>target.amounts[k]!==e.amounts[k]))throw Error("invalid_reversal");
   active.delete(target.periodKey!);reversed.add(target.id);sign=-1;
   lastPayDate=Array.from(active.values()).at(-1)?.payDate??(opening?.payCount?opening.payDate:null);
  }else throw Error("invalid_ledger_event");
  for(const k of moneyKeys){totals[k]=totals[k]+sign*e.amounts[k];requireCents(totals[k]);}
  payCount+=sign*e.payCount;if(payCount<0||payCount>53)throw Error("invalid_ledger_pay_count");
  ids.add(e.id);keys.add(e.key);
 }
 const ytd:YtdState={...zeroYtd(year),payCount,lastPayDate,...Object.fromEntries(ytdMoneyKeys.map(k=>[k,totals[k]]))};
 return {version:events.length,openingVerified:opening!==null,ytd,incomeTaxCents:totals.incomeTaxCents,activePeriodKeys:Array.from(active.keys())};
}
export function planLedgerAppend(workerId:string,year:number,events:readonly LedgerEvent[],expectedVersion:number,request:Omit<LedgerEvent,"sequence">){
 const current=replayLedger(workerId,year,events);
 const candidate:LedgerEvent={...request,sequence:events.length+1,amounts:{...request.amounts}};
 const existing=events.find(e=>e.key===request.key);
 if(existing){if(fingerprint(existing)!==fingerprint(candidate))throw Error("idempotency_conflict");return {event:copy(existing),state:current,replayed:true as const};}
 if(expectedVersion!==current.version)throw Error("stale_ytd_version");
 const state=replayLedger(workerId,year,[...events,candidate]);
 return {event:copy(candidate),state,replayed:false as const};
}
