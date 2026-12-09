"use client";
import {useEffect,useState} from "react";
type Profile={id:string;full_name:string};
type Entry={userId:string;workDate:string;minutes:number};
const fields=[["incomeTaxCents","Income tax (federal + Ontario)"],["cppCents","Employee CPP"],["cpp2Cents","Employee CPP2"],["eiCents","Employee EI"],["employerCppCents","Employer CPP"],["employerCpp2Cents","Employer CPP2"],["employerEiCents","Employer EI"]] as const;
const cents=(v:string)=>{if(!/^\d{1,9}(\.\d{1,2})?$/.test(v.trim()))throw Error("invalid_amount");const [a,b=""]=v.trim().split(".");return Number(a)*100+Number(b.padEnd(2,"0"))};
export default function AccountingPayroll({token,language}:{token:string;language:"en"|"fa"}){
 const fa=language==="fa";
 const [data,setData]=useState<{profiles:Profile[];entries:Entry[]}|null>(null),[loadError,setLoadError]=useState(false);
 const [person,setPerson]=useState(""),[month,setMonth]=useState(""),[payDate,setPayDate]=useState(""),[kind,setKind]=useState("full_time"),[annual,setAnnual]=useState("");
 const [deductions,setDeductions]=useState<Record<string,string>>({}),[reference,setReference]=useState(""),[reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{const c=new AbortController();setData(null);setLoadError(false);if(token)void (async()=>{try{const r=await fetch("/api/admin/access-manager/timesheet",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.profiles)||!Array.isArray(b.entries))throw Error();if(!c.signal.aborted)setData(b)}catch{if(!c.signal.aborted)setLoadError(true)}})();return()=>c.abort()},[token]);
 const minutes=data?.entries.filter(e=>e.userId===person&&e.workDate.startsWith(month)).reduce((n,e)=>n+e.minutes,0);
 const field={width:"100%",display:"block"};
 async function generate(){
  if(busy||!person||!month||!payDate||!reviewed||!reference.trim())return;
  setBusy(true);setMessage("");
  try{
   const payload={profileId:person,month,payDate,kind,annualSalaryCents:cents(annual),reference,reviewed,...Object.fromEntries(fields.map(([k])=>[k,cents(deductions[k]??"")]))};
   const response=await fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(!response.ok||!response.headers.get("content-type")?.includes("application/pdf"))throw Error();
   const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download="linkoteq-pay-statement-draft-"+month+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setMessage(fa?"پیش‌نویس PDF آماده شد؛ فیش رسمی صادر نشده است.":"PDF draft generated; no official statement issued.");
  }catch{setMessage(fa?"تهیه پیش‌نویس ناموفق بود. اطلاعات و تمام کسورات را بررسی کنید.":"Draft generation failed. Check all fields and deductions.")}
  finally{setBusy(false)}
 }
 return <section><h3>{fa?"حقوق و فیش ماهانه":"Monthly payroll & pay statement"}</h3>
 <p>{fa?"پیش‌نویس PDF با حقوق ثابت ماه کامل و مبالغ کسورات واردشده از CRA. هیچ حقوقی ثبت یا پرداخت نمی‌شود.":"PDF draft for a full month of fixed salary using CRA amounts entered by the owner. No payroll posting or payment."}</p>
 {loadError?<p role="alert">Timesheet unavailable.</p>:!data?<p role="status">Loading employees…</p>:<fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>{fa?"کارمند":"Employee"}<select style={field} value={person} onChange={e=>{setPerson(e.target.value);setReviewed(false)}}><option value="">Select employee</option>{data.profiles.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
 <label>{fa?"ماه کارکرد":"Payroll month"}<input style={field} type="month" value={month} onChange={e=>{setMonth(e.target.value);setReviewed(false)}}/></label>
 <label>{fa?"تاریخ پرداخت":"Pay date"}<input style={field} type="date" value={payDate} onChange={e=>{setPayDate(e.target.value);setReviewed(false)}}/></label>
 {person&&month&&<p>{fa?"کارکرد خام (تأیید نشده)":"Raw logged hours (not approved)"}: {((minutes??0)/60).toFixed(2)}</p>}
 <label>{fa?"نوع همکاری":"Employment type"}<select style={field} value={kind} onChange={e=>{setKind(e.target.value);setReviewed(false)}}><option value="full_time">Full-time employee</option><option value="part_time">Part-time employee</option><option value="contractor">Independent contractor</option></select></label>
 {kind==="contractor"?<p>{fa?"پیمانکار مستقل باید از مسیر صورتحساب پرداختنی ثبت شود؛ فیش حقوق کارکنان صادر نمی‌شود.":"Genuine contractors use vendor bills, not employee pay statements. Contractor billing is not enabled here."}</p>:<>
 <label>{fa?"حقوق سالانه توافق‌شده CAD":"Agreed annual salary CAD"}<input style={field} inputMode="decimal" value={annual} onChange={e=>{setAnnual(e.target.value);setReviewed(false)}}/></label>
 <p>{fa?"ناخالص تقریبی یک ماه کامل":"Full-month gross"}: CAD {(()=>{try{return (cents(annual)/1200).toFixed(2)}catch{return "—"}})()}</p>
 <h4>{fa?"کسورات و سهم کارفرما":"Deductions & employer contributions"}</h4>
 <p><a href="https://www.canada.ca/en/revenue-agency/services/e-services/digital-services-businesses/payroll-deductions-online-calculator.html" target="_blank" rel="noreferrer">CRA Payroll Deductions Online Calculator (PDOC)</a></p>
 <p>{fa?"مبالغ را از محاسبه معتبر CRA وارد کنید؛ حتی صفر باید صریح وارد شود.":"Enter all amounts from the applicable CRA calculation; enter zero explicitly where applicable."}</p>
 {fields.map(([key,label])=><label key={key}>{label} (CAD)<input style={field} inputMode="decimal" value={deductions[key]??""} onChange={e=>{setDeductions(d=>({...d,[key]:e.target.value}));setReviewed(false)}}/></label>)}
 <label>{fa?"مرجع محاسبه (بدون اطلاعات محرمانه)":"Calculation reference (no sensitive identifiers)"}<input style={field} maxLength={200} value={reference} onChange={e=>{setReference(e.target.value);setReviewed(false)}}/></label>
 <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> {fa?"تأیید می‌کنم این ماه کامل با حقوق ثابت است و مبالغ کسورات از محاسبه معتبر CRA وارد شده‌اند.":"I confirm this is a full fixed-salary month and the entered amounts come from the applicable CRA calculation."}</label>
 <button type="button" disabled={!reviewed||!person||!month||!payDate||!annual||!reference.trim()||fields.some(([k])=>!deductions[k]?.trim())} onClick={()=>void generate()}>{busy?"Generating…":fa?"دانلود پیش‌نویس فیش PDF":"Download draft pay statement PDF"}</button></>}
 </fieldset>}
 {message&&<p role="status">{message}</p>}
 <p>{fa?"این نسخه حقوق ساعتی، اضافه‌کاری، مرخصی و صدور رسمی فیش را پشتیبانی نمی‌کند.":"Hourly wages, overtime, leave adjustments and official issuance are not yet supported."}</p></section>
}
