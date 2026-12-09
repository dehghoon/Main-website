"use client";
import {useEffect,useState} from "react";
type Profile={id:string;full_name:string};
type Entry={userId:string;workDate:string;minutes:number};
type Context={worker:{id:string;employment_kind:string;start_date:string}|null;compensation:{id:string;basis:string;annual_salary_cents:number|null;hourly_rate_cents:number|null;contract_fee_cents:number|null}|null;entries:{id:string;work_date:string;duration_minutes:number}[];rawMinutes:number;grossPreviewCents:number|null};
const fields=[["incomeTaxCents","Income tax (federal + Ontario)"],["cppCents","Employee CPP"],["cpp2Cents","Employee CPP2"],["eiCents","Employee EI"],["employerCppCents","Employer CPP"],["employerCpp2Cents","Employer CPP2"],["employerEiCents","Employer EI"]] as const;
const cents=(v:string)=>{if(!/^\d{1,9}(\.\d{1,2})?$/.test(v.trim()))throw Error("invalid_amount");const [a,b=""]=v.trim().split(".");return Number(a)*100+Number(b.padEnd(2,"0"))};
export default function AccountingPayroll({token,language}:{token:string;language:"en"|"fa"}){
 const fa=language==="fa";
 const [data,setData]=useState<{profiles:Profile[];entries:Entry[]}|null>(null),[loadError,setLoadError]=useState(false);
 const [person,setPerson]=useState(""),[month,setMonth]=useState(""),[payDate,setPayDate]=useState(""),[kind,setKind]=useState("full_time"),[annual,setAnnual]=useState("");
 const [deductions,setDeductions]=useState<Record<string,string>>({}),[reference,setReference]=useState(""),[reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{const c=new AbortController();setData(null);setLoadError(false);if(token)void (async()=>{try{const r=await fetch("/api/admin/access-manager/timesheet",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.profiles)||!Array.isArray(b.entries))throw Error();if(!c.signal.aborted)setData(b)}catch{if(!c.signal.aborted)setLoadError(true)}})();return()=>c.abort()},[token]);
 const [context,setContext]=useState<Context|null>(null),[contextError,setContextError]=useState(false),[revision,setRevision]=useState(0);
 const [start,setStart]=useState(""),[basis,setBasis]=useState("annual_salary"),[amount,setAmount]=useState(""),[classified,setClassified]=useState(false);
 useEffect(()=>{const controller=new AbortController();setContext(null);setContextError(false);setReviewed(false);setClassified(false);setAnnual("");setDeductions({});setReference("");setAmount("");setStart("");setKind("full_time");setBasis("annual_salary");
 if(!person||!month||!token)return;
 void(async()=>{try{const r=await fetch("/api/admin/access-manager/accounting/payroll-context?"+new URLSearchParams({profileId:person,month}),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.entries))throw Error();if(!controller.signal.aborted){setContext(b);if(b.worker)setKind(b.worker.employment_kind);if(b.compensation?.annual_salary_cents)setAnnual((b.compensation.annual_salary_cents/100).toFixed(2));}}catch{if(!controller.signal.aborted)setContextError(true)}})();return()=>controller.abort()},[token,person,month,revision]);
 const minutes=context?.rawMinutes;
 async function configure(){
  if(!context||context.worker||!classified||busy)return;
  setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/access-manager/accounting/payroll-context",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({profileId:person,kind,start,basis,amountCents:cents(amount),classificationReviewed:classified})});const b=await r.json();if(!r.ok||b.status!=="configured")throw Error();setMessage("Compensation saved. Select a full month covered by the agreement.");setRevision(n=>n+1)}catch{setMessage("Configuration not confirmed. Refresh before retrying.")}finally{setBusy(false)}
 }

 const field={width:"100%",display:"block"};
 async function generate(saveJournal=false){
  if(busy||!person||!month||!payDate||!reviewed||!reference.trim()||context?.compensation?.basis!=="annual_salary"||context.worker?.employment_kind==="contractor")return;
  setBusy(true);setMessage("");
  try{
   const payload={profileId:person,month,payDate,kind,annualSalaryCents:cents(annual),reference,reviewed,action:saveJournal?"save_journal":"pdf",...Object.fromEntries(fields.map(([k])=>[k,cents(deductions[k]??"")]))};
   const response=await fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(saveJournal){const b=await response.json();if(!response.ok||b.status!=="draft")throw Error();setMessage("Balanced payroll journal saved in Documents. Not posted or sent to Wave.");return;}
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
 {person&&month&&(!context?<p role={contextError?"alert":"status"}>{contextError?"Monthly Timesheet or compensation unavailable.":"Loading monthly Timesheet and compensation…"}</p>:<>
 <p>{fa?"کارکرد خام (تأیید نشده)":"Raw logged hours (not approved)"}: {((minutes??0)/60).toFixed(2)} · {context.entries.length} entries</p>
 <details><summary>View monthly time entries</summary>{context.entries.length?context.entries.map(e=><p key={e.id}>{e.work_date} · {(e.duration_minutes/60).toFixed(2)} h</p>):<p>No logged entries in this month.</p>}</details>
 {!context.worker?<><h4>One-time compensation setup</h4><label>Employment type<select style={field} value={kind} onChange={e=>{setKind(e.target.value);setBasis(e.target.value==="contractor"?"hourly":"annual_salary");setClassified(false)}}><option value="full_time">Full-time employee</option><option value="part_time">Part-time employee</option><option value="contractor">Independent contractor</option></select></label>
 <label>Agreement start<input style={field} type="date" value={start} onChange={e=>{setStart(e.target.value);setClassified(false)}}/></label>
 <label>Compensation basis<select style={field} value={basis} onChange={e=>{setBasis(e.target.value);setClassified(false)}}>{kind!=="contractor"&&<option value="annual_salary">Agreed annual salary</option>}<option value="hourly">Hourly rate</option>{kind==="contractor"&&<option value="contract_fee">Contract fee</option>}</select></label>
 <label>Agreed amount (CAD)<input style={field} inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);setClassified(false)}}/></label>
 <label><input type="checkbox" checked={classified} onChange={e=>setClassified(e.target.checked)}/> I confirm the employment classification and Ontario agreement details.</label>
 <button type="button" disabled={!classified||!start||!amount||busy} onClick={()=>void configure()}>Save initial compensation</button><p>Initial agreement only. Changes and historical corrections require a separate reviewed workflow.</p></>:<>
 <p>Employment: {context.worker.employment_kind} · Agreement start: {context.worker.start_date}</p>
 {!context.compensation?<p role="alert">No single active agreement covers this full month. No payroll draft can be generated.</p>:<>
 <p>Compensation basis: {context.compensation.basis} · CAD {((context.compensation.annual_salary_cents??context.compensation.hourly_rate_cents??context.compensation.contract_fee_cents??0)/100).toFixed(2)}</p>
 <p>Gross preview: {context.grossPreviewCents===null?"Not available":"CAD "+(context.grossPreviewCents/100).toFixed(2)}</p>
 {context.compensation.basis!=="annual_salary"||context.worker.employment_kind==="contractor"?<p>Hourly preview uses unapproved logged time only. Payable hours, contractor bills and final payroll are not enabled until approval and statutory checks are implemented.</p>:<>
 <h4>{fa?"کسورات و سهم کارفرما":"Deductions & employer contributions"}</h4>
 <p><a href="https://www.canada.ca/en/revenue-agency/services/e-services/digital-services-businesses/payroll-deductions-online-calculator.html" target="_blank" rel="noreferrer">CRA Payroll Deductions Online Calculator (PDOC)</a></p>
 <p>{fa?"مبالغ را از محاسبه معتبر CRA وارد کنید؛ حتی صفر باید صریح وارد شود.":"Enter all amounts from the applicable CRA calculation; enter zero explicitly where applicable."}</p>
 {fields.map(([key,label])=><label key={key}>{label} (CAD)<input style={field} inputMode="decimal" value={deductions[key]??""} onChange={e=>{setDeductions(d=>({...d,[key]:e.target.value}));setReviewed(false)}}/></label>)}
 <label>{fa?"مرجع محاسبه (بدون اطلاعات محرمانه)":"Calculation reference (no sensitive identifiers)"}<input style={field} maxLength={200} value={reference} onChange={e=>{setReference(e.target.value);setReviewed(false)}}/></label>
 <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> {fa?"تأیید می‌کنم این ماه کامل با حقوق ثابت است و مبالغ کسورات از محاسبه معتبر CRA وارد شده‌اند.":"I confirm this is a full fixed-salary month and the entered amounts come from the applicable CRA calculation."}</label>
 <button type="button" disabled={!reviewed||!person||!month||!payDate||!annual||!reference.trim()||fields.some(([k])=>!deductions[k]?.trim())} onClick={()=>void generate()}>{busy?"Generating…":fa?"دانلود پیش‌نویس فیش PDF":"Download draft pay statement PDF"}</button> <button type="button" disabled={!reviewed||!person||!month||!payDate||!annual||!reference.trim()||fields.some(([k])=>!deductions[k]?.trim())} onClick={()=>void generate(true)}>Save balanced payroll journal draft</button></>}
 </>}
 </>}
 </>)}
 </fieldset>}
 {message&&<p role="status">{message}</p>}
 <p>{fa?"این نسخه حقوق ساعتی، اضافه‌کاری، مرخصی و صدور رسمی فیش را پشتیبانی نمی‌کند.":"Hourly wages, overtime, leave adjustments and official issuance are not yet supported."}</p></section>
}
