"use client";
import {useState} from "react";
import type {YtdState} from "@/lib/command-center/accounting/payroll-engine/contributions";
const fields=[["grossCents","Gross pay","حقوق ناخالص"],["pensionableCents","Pensionable pay","درآمد مشمول CPP"],["insurableCents","Insurable pay","درآمد مشمول EI"],["cppCents","Employee CPP","CPP کارمند"],["cpp2Cents","Employee CPP2","CPP2 کارمند"],["eiCents","Employee EI","EI کارمند"],["employerCppCents","Employer CPP","CPP کارفرما"],["employerCpp2Cents","Employer CPP2","CPP2 کارفرما"],["employerEiCents","Employer EI","EI کارفرما"],["incomeTaxCents","Income tax withheld","مالیات کسر شده"]] as const;
const cents=(s:string)=>{if(!/^\d{1,9}(\.\d{1,2})?$/.test(s.trim()))throw Error("invalid_amount");const [a,b=""]=s.trim().split(".");return Number(a)*100+Number(b.padEnd(2,"0"))};
export default function AccountingPayrollOpening({token,language,person,payDate,onRecorded}:{token:string;language:"en"|"fa";person:string;payDate:string;onRecorded:()=>void}){
 const t=(en:string,fa:string)=>language==="fa"?fa:en;
 const [mode,setMode]=useState(""),[count,setCount]=useState(""),[date,setDate]=useState(""),[amounts,setAmounts]=useState<Record<string,string>>({}),[ref,setRef]=useState(""),[file,setFile]=useState<File|null>(null),[reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const field={width:"100%",display:"block"};
 const changed=()=>{setReviewed(false);setMessage("")};
 const ready=!!(person&&payDate&&mode&&ref.trim().length>=3&&file&&reviewed&&(mode==="zero"||(/^[1-9]$|^1[01]$/.test(count)&&date&&fields.every(([k])=>amounts[k]?.trim()))));
 async function save(){
  if(!ready||busy||!file)return;
  setBusy(true);setMessage("");
  try{
   const vals=Object.fromEntries(fields.map(([k])=>[k,mode==="zero"?0:cents(amounts[k]??"")]));
   const {incomeTaxCents,...a}=vals;
   const ytd={year:Number(payDate.slice(0,4)),payCount:mode==="zero"?0:Number(count),lastPayDate:mode==="zero"?null:date,...a} as YtdState;
   const form=new FormData();form.append("payload",JSON.stringify({profileId:person,payDate,ytd,incomeTaxCents,reference:ref,reviewed,confirmImport:true}));form.append("evidence",file);
   const r=await fetch("/api/admin/access-manager/accounting/payroll-opening",{method:"POST",headers:{Authorization:"Bearer "+token},body:form,cache:"no-store"});const b=await r.json();
   if(!r.ok||b.status!=="opening_recorded"||b.canFinalize!==false)throw Error(typeof b.error==="string"?b.error:"opening_import_unconfirmed");
   setMessage(t("Opening recorded. No payroll issued or paid.","مانده افتتاحیه ثبت شد. حقوق صادر یا پرداخت نشده است."));setReviewed(false);onRecorded();
  }catch(e){setMessage(t("Import not confirmed: ","ثبت تأیید نشد: ")+(e instanceof Error?e.message:"unknown_error"))}finally{setBusy(false)}
 }
 return <details><summary>{t("Import documented opening YTD (one time per employee/year)","ورود سوابق افتتاحیه مستند (یک بار برای هر کارمند و سال)")}</summary>
 <p>{t("Use an actual prior payroll summary, or a signed declaration of no previous payments with this employer. The PDF is stored privately and hashed. This is owner-attested history, not CRA validation. An opening cannot be overwritten; corrections require a separate reviewed workflow.","خلاصه واقعی حقوق قبلی یا اظهارنامه امضاشده مبنی بر عدم پرداخت قبلی همین کارفرما را بارگذاری کنید. PDF خصوصی و هش‌شده نگهداری می‌شود. این تأیید مالک است نه اعتبارسنجی CRA. مانده افتتاحیه قابل بازنویسی نیست.")}</p>
 {!payDate?<p>{t("Choose a pay date first.","ابتدا تاریخ پرداخت را انتخاب کنید.")}</p>:<fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>{t("Opening type","نوع مانده")}<select style={field} value={mode} onChange={e=>{setMode(e.target.value);changed()}}><option value="">—</option><option value="zero">{t("No prior payments — documented","بدون پرداخت قبلی — مستند")}</option><option value="prior">{t("Prior payroll — documented","حقوق قبلی — مستند")}</option></select></label>
 {mode==="prior"&&<><label>{t("Prior monthly pays (1–11)","تعداد پرداخت ماهانه قبلی")}<input style={field} inputMode="numeric" value={count} onChange={e=>{setCount(e.target.value);changed()}}/></label><label>{t("Last actual pay date","آخرین تاریخ پرداخت واقعی")}<input style={field} type="date" value={date} onChange={e=>{setDate(e.target.value);changed()}}/></label>{fields.map(([k,en,fa])=><label key={k}>{t(en,fa)} (CAD)<input style={field} inputMode="decimal" value={amounts[k]??""} onChange={e=>{setAmounts(v=>({...v,[k]:e.target.value}));changed()}}/></label>)}</>}
 <label>{t("Evidence PDF (max 2 MB)","سند PDF (حداکثر ۲ مگابایت)")}<input style={field} type="file" accept="application/pdf" onChange={e=>{setFile(e.target.files?.[0]??null);changed()}}/></label>
 <label>{t("Source reference (no SIN or banking details)","مرجع سند (بدون شماره SIN یا اطلاعات بانکی)")}<input style={field} maxLength={200} value={ref} onChange={e=>{setRef(e.target.value);changed()}}/></label>
 <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> {t("I reviewed the actual evidence, confirm it belongs to this employee and pay-date year, and authorize one immutable opening record. This does not authorize any payment.","سند واقعی را بررسی کرده‌ام، تعلق آن به همین کارمند و سال پرداخت را تأیید می‌کنم و اجازه ثبت یک مانده افتتاحیه غیرقابل بازنویسی را می‌دهم. این اجازه پرداخت نیست.")}</label>
 <button type="button" disabled={!ready||busy} onClick={()=>void save()}>{t("Record reviewed opening","ثبت مانده افتتاحیه بررسی‌شده")}</button>
 </fieldset>}
 {message&&<p role="status">{message}</p>}
 </details>;
}
