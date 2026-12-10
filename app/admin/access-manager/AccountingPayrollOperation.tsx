"use client";
import {useEffect,useState} from "react";
type Operation={eventId:string;journalId:string;paid:boolean;pdocReviewed:boolean;event:{payDate:string;amounts:Record<string,number>}};
const cad=(n:number)=>"CAD "+(n/100).toFixed(2);
export default function AccountingPayrollOperation({token,language,person,month,revision}:{token:string;language:"en"|"fa";person:string;month:string;revision:number}){
 const t=(en:string,fa:string)=>language==="fa"?fa:en;
 const [op,setOp]=useState<Operation|null>(null),[error,setError]=useState(""),[actual,setActual]=useState(""),[net,setNet]=useState(""),[reference,setReference]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[reload,setReload]=useState(0),[loaded,setLoaded]=useState(false);
 useEffect(()=>{const c=new AbortController();setLoaded(false);setOp(null);setError("");setActual("");setNet("");setReference("");setConfirmed(false);if(person&&month&&token)void(async()=>{try{const r=await fetch("/api/admin/access-manager/accounting/payroll-operation",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"status",profileId:person,month}),cache:"no-store",signal:c.signal});const b=await r.json();if(!r.ok)throw Error(b.error??"status_unavailable");if(!c.signal.aborted){setOp(b.operation);setLoaded(true)}}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"status_unavailable")}})();return()=>c.abort()},[token,person,month,revision,reload]);
 const a=op?.event.amounts,expected=a?a.grossCents-a.incomeTaxCents-a.cppCents-a.cpp2Cents-a.eiCents:0;
 async function record(){if(!op||op.paid||!confirmed||busy)return;setBusy(true);setError("");
 try{if(!/^\d{1,9}(\.\d{1,2})?$/.test(net.trim()))throw Error("invalid_net");const [whole,fraction=""]=net.trim().split(".");const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));if(cents!==expected||actual!==op.event.payDate)throw Error("prepared_payment_mismatch");
 const r=await fetch("/api/admin/access-manager/accounting/payroll-operation",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"record_paid",profileId:person,month,eventId:op.eventId,actualDate:actual,netCents:cents,reference,confirmPaid:true}),cache:"no-store"});const b=await r.json();if(!r.ok||b.status!=="manual_payment_recorded"||b.paid!==true||b.transferInitiated!==false)throw Error(b.error??"payment_record_unconfirmed");setOp(v=>v?{...v,paid:true}:v);setConfirmed(false);
 }catch(e){setError(e instanceof Error?e.message:"payment_record_unconfirmed")}finally{setBusy(false)}}
 return <section style={{margin:"12px 0",border:"1px solid #aaa",padding:12,borderRadius:8}}>
 <h4>{t("Prepared payroll / actual payment confirmation","حقوق آماده‌شده / تأیید پرداخت واقعی")}</h4>
 <button type="button" disabled={busy} onClick={()=>setReload(n=>n+1)}>{t("Refresh recorded status","بازخوانی وضعیت")}</button>
 {error&&<p role="alert">{error}</p>}
 {loaded&&!op?<p>{t("No prepared automatic payroll for this month.","برای این ماه حقوق خودکار آماده نشده است.")}</p>:null}
 {op&&a&&<><p>{op.paid?t("Manual payment recorded in YTD; no transfer or journal posting initiated.","پرداخت دستی در YTD ثبت شد؛ هیچ انتقال یا ثبت نهایی سند انجام نشد."):t("Prepared — unpaid/unconfirmed","آماده — پرداخت تأیید نشده")}</p>
 <p>{t("Expected net","خالص مورد انتظار")}: {cad(expected)} · {t("Pay date","تاریخ پرداخت")}: {op.event.payDate}</p>
 <p>{t("CRA liability","بدهی CRA")}: {cad(a.incomeTaxCents+a.cppCents+a.cpp2Cents+a.eiCents+a.employerCppCents+a.employerCpp2Cents+a.employerEiCents)} · {t("Journal draft","سند پیش‌نویس")}: {op.journalId}</p>
 {!op.paid&&<fieldset disabled={busy} style={{minWidth:0}}><p>{t("Only after actual manual bank payment, enter its actual date, net amount and non-sensitive evidence reference. This records YTD; it does not pay anyone or CRA.","فقط پس از پرداخت واقعی دستی بانکی، تاریخ و مبلغ خالص واقعی و مرجع غیرمحرمانه سند را وارد کنید. این کار صرفاً YTD را ثبت می‌کند.")}</p>
 <label style={{display:"block"}}>{t("Actual date","تاریخ واقعی")}<input type="date" value={actual} onChange={e=>{setActual(e.target.value);setConfirmed(false)}}/></label>
 <label style={{display:"block"}}>{t("Actual net CAD","مبلغ خالص واقعی")}<input inputMode="decimal" value={net} onChange={e=>{setNet(e.target.value);setConfirmed(false)}}/></label>
 <label style={{display:"block"}}>{t("Payment evidence reference (no bank details)","مرجع سند پرداخت (بدون اطلاعات بانکی)")}<input maxLength={200} value={reference} onChange={e=>{setReference(e.target.value);setConfirmed(false)}}/></label>
 <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t("I confirm this exact amount has already been paid manually on this date.","تأیید می‌کنم این مبلغ دقیق قبلاً به‌صورت دستی در این تاریخ پرداخت شده است.")}</label>
 <button type="button" disabled={!confirmed||busy||actual!==op.event.payDate||!net||reference.trim().length<3} onClick={()=>void record()}>{t("Record actual paid payroll in YTD","ثبت حقوق پرداخت‌شده در YTD")}</button></fieldset>}</>}
 </section>
}
