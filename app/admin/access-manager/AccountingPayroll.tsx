"use client";
import {useEffect,useState} from "react";
import AccountingPayrollShadow from "./AccountingPayrollShadow";
import AccountingPayrollOperation from "./AccountingPayrollOperation";
import AccountingPayrollOpening from "./AccountingPayrollOpening";
type Profile={id:string;full_name:string};
type Entry={id:string;userId:string;workDate:string;minutes:number};
type Context={worker:{id:string;employment_kind:string;start_date:string}|null;compensation:{id:string;basis:string;annual_salary_cents:number|null;hourly_rate_cents:number|null;contract_fee_cents:number|null}|null;entries:{id:string;work_date:string;duration_minutes:number}[];rawMinutes:number;approvalStatus:"approved"|"stale"|"not_approved";approvedMinutes:number|null;approvedEntryIds:string[];grossPreviewCents:number|null};
const fields=[["incomeTaxCents","Income tax (federal + Ontario)"],["cppCents","Employee CPP"],["cpp2Cents","Employee CPP2"],["eiCents","Employee EI"],["employerCppCents","Employer CPP"],["employerCpp2Cents","Employer CPP2"],["employerEiCents","Employer EI"]] as const;
const cents=(v:string)=>{if(!/^\d{1,9}(\.\d{1,2})?$/.test(v.trim()))throw Error("invalid_amount");const [a,b=""]=v.trim().split(".");return Number(a)*100+Number(b.padEnd(2,"0"))};
export default function AccountingPayroll({token,language,initialPerson="",initialMonth=""}:{token:string;language:"en"|"fa";initialPerson?:string;initialMonth?:string}){
 const fa=language==="fa";
 const [sourceRefresh,setSourceRefresh]=useState(0);
 const [operationRevision,setOperationRevision]=useState(0);
 const [data,setData]=useState<{profiles:Profile[];entries:Entry[]}|null>(null),[loadError,setLoadError]=useState(false);
 const [person,setPerson]=useState(initialPerson),[month,setMonth]=useState(initialMonth),[payDate,setPayDate]=useState(""),[kind,setKind]=useState("full_time");
 const [deductions,setDeductions]=useState<Record<string,string>>({}),[reference,setReference]=useState(""),[reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{const c=new AbortController();setData(null);setLoadError(false);if(token)void (async()=>{try{const r=await fetch("/api/admin/access-manager/timesheet",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.profiles)||!Array.isArray(b.entries))throw Error();if(!c.signal.aborted)setData(b)}catch{if(!c.signal.aborted)setLoadError(true)}})();return()=>c.abort()},[token,sourceRefresh]);
 const [context,setContext]=useState<Context|null>(null),[contextError,setContextError]=useState(false),[revision,setRevision]=useState(0);
 const [selected,setSelected]=useState<string[]>([]),[timeReviewed,setTimeReviewed]=useState(false);
 const [start,setStart]=useState(""),[basis,setBasis]=useState("annual_salary"),[amount,setAmount]=useState(""),[classified,setClassified]=useState(false);
 useEffect(()=>{const controller=new AbortController();setContext(null);setContextError(false);setSelected([]);setTimeReviewed(false);setReviewed(false);setClassified(false);setDeductions({});setReference("");setAmount("");setStart("");setKind("full_time");setBasis("annual_salary");
 if(!person||!month||!token)return;
 void(async()=>{try{const r=await fetch("/api/admin/access-manager/accounting/payroll-context?"+new URLSearchParams({profileId:person,month}),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.entries))throw Error();if(!controller.signal.aborted){setContext(b);setSelected(b.approvedEntryIds??[]);if(b.worker)setKind(b.worker.employment_kind);}}catch{if(!controller.signal.aborted)setContextError(true)}})();return()=>controller.abort()},[token,person,month,revision]);
 const sourceEntries=(data?.entries??[]).filter(e=>e.userId===person&&e.workDate.slice(0,7)===month);
 const personMonths=Array.from(new Set((data?.entries??[]).filter(e=>e.userId===person).map(e=>e.workDate.slice(0,7)))).sort().reverse();
 const minutes=context?.rawMinutes??sourceEntries.reduce((n,e)=>n+e.minutes,0);
 function choosePerson(id:string){
  if(id===person)return;
  setPerson(id);setContext(null);setReviewed(false);setSelected([]);setTimeReviewed(false);setContextError(false);setMessage("");
  const latest=(data?.entries??[]).filter(e=>e.userId===id).map(e=>e.workDate.slice(0,7)).sort().reverse()[0];
  if(latest)setMonth(latest);else setMonth("");
 }
 function chooseMonth(value:string){if(value===month)return;setMonth(value);setContext(null);setReviewed(false);setSelected([]);setTimeReviewed(false);setContextError(false);setMessage("");}

 async function configure(){
  if(!context||context.worker||!classified||busy)return;
  setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/access-manager/accounting/payroll-context",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({profileId:person,kind,start,basis,amountCents:cents(amount),classificationReviewed:classified})});const b=await r.json();if(!r.ok||b.status!=="configured")throw Error();setMessage("Compensation saved. Select a full month covered by the agreement.");setRevision(n=>n+1)}catch{setMessage("Configuration not confirmed. Refresh before retrying.")}finally{setBusy(false)}
 }

 async function approveTime(){
  if(!context||!context.worker||!timeReviewed||busy||context.approvalStatus!=="not_approved")return;
  setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/access-manager/accounting/payroll-context",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"approve_time",profileId:person,month,reviewed:timeReviewed,snapshot:context.entries,selected})});const b=await r.json();if(!r.ok||b.status!=="approved")throw Error();setMessage("Monthly time snapshot approved.");setRevision(n=>n+1)}catch{setMessage("Approval not confirmed. Reload the month before retrying.")}finally{setBusy(false)}
 }
 const field={width:"100%",display:"block"};
 async function generate(saveJournal=false,combined=false){
  if(busy||!person||!month||!payDate||!reviewed||!reference.trim()||!context?.compensation||!["annual_salary","hourly"].includes(context.compensation.basis)||context.approvalStatus!=="approved"||context.worker?.employment_kind==="contractor")return;
  setBusy(true);setMessage("");
  try{
   const payload={profileId:person,month,payDate,kind,basis:context.compensation.basis,reference,reviewed,action:saveJournal?"save_journal":"pdf",...Object.fromEntries(fields.map(([k])=>[k,cents(deductions[k]??"")]))};
   const submit=(action:string)=>fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({...payload,action})});
   if(combined){
    const response=await submit("prepare_both");
    const draftId=response.headers.get("X-Linkoteq-Journal-Draft-Id");
    if(!response.ok||!draftId||response.headers.get("X-Linkoteq-Payroll-Status")!=="draft"||!response.headers.get("content-type")?.includes("application/pdf"))throw Error("combined_not_confirmed");
    try{
     const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download="linkoteq-pay-statement-draft-"+month+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
     setMessage(fa?"سند حقوق ذخیره و پیش‌نویس فیش دانلود شد؛ پرداخت یا صدور رسمی انجام نشد.":"Payroll journal saved and draft PDF downloaded. No official issuance or payment.");
    }catch{setMessage(fa?"سند حقوق ذخیره شد، اما دانلود فیش ناموفق بود؛ با همان اطلاعات دوباره تهیه کنید.":"Journal saved, but PDF download failed. Retry with unchanged inputs.")}
    return;
   }
   const response=await submit(payload.action);
   if(saveJournal){const b=await response.json();if(!response.ok||b.status!=="draft")throw Error();setMessage("Balanced payroll journal saved in Documents. Not posted or sent to Wave.");return;}
   if(!response.ok||!response.headers.get("content-type")?.includes("application/pdf"))throw Error();
   const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download="linkoteq-pay-statement-draft-"+month+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setMessage(fa?"پیش‌نویس PDF آماده شد؛ فیش رسمی صادر نشده است.":"PDF draft generated; no official statement issued.");
  }catch{setMessage(fa?"تهیه پیش‌نویس ناموفق بود. اطلاعات و تمام کسورات را بررسی کنید.":"Draft generation failed. Check all fields and deductions.")}
  finally{setBusy(false)}
 }
 return <section><h3>{fa?"حقوق و فیش ماهانه":"Monthly payroll & pay statement"}</h3>
 <ol><li>{fa?"انتخاب کارمند و ماه":"Select employee and month"}</li><li>{fa?"بازبینی و تأیید کارکرد":"Review and approve timesheet"}</li><li>{fa?"محاسبه خودکار حقوق و بررسی نتیجه":"Calculate payroll automatically and review the result"}</li><li>{fa?"تهیه فیش و سند در یک مرحله":"Generate pay statement and journal together"}</li></ol><p>{fa?"حقوق عادی از قرارداد، کارکرد تأییدشده و سوابق YTD محاسبه می‌شود. پس از بررسی مالک، پیش‌نویس فیش و سند تهیه می‌شود. پرداخت دستی است.":"Ordinary pay is calculated from saved compensation, approved time and reviewed YTD. Prepare the PDF and journal after owner review. Payments remain manual."}</p>
 {loadError?<p role="alert">Timesheet unavailable.</p>:!data?<p role="status">Loading employees…</p>:<fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>{fa?"کارمند":"Employee"}<select style={field} value={person} onChange={e=>choosePerson(e.target.value)}><option value="">Select employee</option>{[...data.profiles].sort((a,b)=>Number(data.entries.some(e=>e.userId===b.id))-Number(data.entries.some(e=>e.userId===a.id))||a.full_name.localeCompare(b.full_name)).map(p=><option key={p.id} value={p.id}>{p.full_name} — {data.entries.filter(e=>e.userId===p.id).length} time entries</option>)}</select></label>
 <label>{fa?"ماه کارکرد":"Payroll month"}<input style={field} type="month" value={month} onChange={e=>chooseMonth(e.target.value)}/></label>{person&&<div><p>{fa?"ماه‌های دارای کارکرد ثبت‌شده":"Months with logged time"}</p>{personMonths.length?personMonths.map(m=><button key={m} type="button" aria-pressed={month===m} onClick={()=>chooseMonth(m)}>{m}</button>):<p>No logged time for this account.</p>}</div>}
 <label>{fa?"تاریخ پرداخت":"Pay date"}<input style={field} type="date" value={payDate} onChange={e=>{setPayDate(e.target.value);setReviewed(false)}}/></label>
 {person&&month&&<section><h4>{fa?"کارکرد مستقیم از Timesheet":"Live Timesheet source"}</h4><p>{(sourceEntries.reduce((n,e)=>n+e.minutes,0)/60).toFixed(2)} h · {sourceEntries.length} entries · {month}</p>{sourceEntries.map(e=><p key={e.id}>{e.workDate} · {(e.minutes/60).toFixed(2)} h</p>)}<button type="button" onClick={()=>{setContext(null);setReviewed(false);setSourceRefresh(n=>n+1);setRevision(n=>n+1)}}>Refresh Timesheet and payroll</button></section>}
 {person&&month&&(!context?<p role={contextError?"alert":"status"}>{contextError?"Payroll configuration unavailable in this deployment. Timesheet source is shown above; payroll actions remain disabled.":"Loading monthly Timesheet and compensation…"}</p>:<>
 <p>{fa?"کارکرد خام (تأیید نشده)":"Raw logged hours (not approved)"}: {((minutes??0)/60).toFixed(2)} · {context.entries.length} entries</p>
 <details open><summary>{fa?"رکوردهای کارکرد ماهانه":"Monthly time entries"}</summary>{context.entries.length?context.entries.map(e=><label key={e.id} style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={selected.includes(e.id)} disabled={!context.worker||context.approvalStatus!=="not_approved"} onChange={ev=>{setSelected(ids=>ev.target.checked?[...ids,e.id]:ids.filter(id=>id!==e.id));setTimeReviewed(false)}}/>{e.work_date} · {(e.duration_minutes/60).toFixed(2)} h</label>):<p>No logged entries in this month.</p>}</details>
 {context.worker&&<section><h4>{fa?"تأیید کارکرد":"Time approval"}</h4>{context.approvalStatus==="approved"?<><p role="status">Approved: {((context.approvedMinutes??0)/60).toFixed(2)} h</p>{context.rawMinutes>0&&context.approvedMinutes===0&&<p role="alert">{fa?"کارکرد ثبت شده ولی صفر ساعت تأیید شده است. حقوق ثابت ماه کامل مستقل از ساعت است؛ اگر تأیید اشتباه بوده، قبل از تهیه فیش اصلاح شود.":"Logged time exists but zero hours were approved. Fixed monthly salary is independent of hours; if approval was incorrect, correct it before preparing payroll."}</p>}</>:context.approvalStatus==="stale"?<p role="alert">Timesheet changed after approval. Payroll is blocked; a reviewed correction is required.</p>:<><button type="button" onClick={()=>{setSelected(context.entries.map(e=>e.id));setTimeReviewed(false)}}>Select all</button> <button type="button" onClick={()=>{setSelected([]);setTimeReviewed(false)}}>Clear selection</button><p>Selected: {(context.entries.filter(e=>selected.includes(e.id)).reduce((n,e)=>n+e.duration_minutes,0)/60).toFixed(2)} h</p><label><input type="checkbox" checked={timeReviewed} onChange={e=>setTimeReviewed(e.target.checked)}/> I reviewed this month's entries and confirm the selected time (including any intentional zero-hour selection).</label><button type="button" disabled={!timeReviewed||busy} onClick={()=>void approveTime()}>Approve monthly time</button></>}</section>}
 {!context.worker?<><h4>One-time compensation setup</h4><label>Employment type<select style={field} value={kind} onChange={e=>{setKind(e.target.value);setBasis(e.target.value==="contractor"?"hourly":"annual_salary");setClassified(false)}}><option value="full_time">Full-time employee</option><option value="part_time">Part-time employee</option><option value="contractor">Independent contractor</option></select></label>
 <label>Agreement start<input style={field} type="date" value={start} onChange={e=>{setStart(e.target.value);setClassified(false)}}/></label>
 <label>Compensation basis<select style={field} value={basis} onChange={e=>{setBasis(e.target.value);setClassified(false)}}>{kind!=="contractor"&&<option value="annual_salary">Agreed annual salary</option>}<option value="hourly">Hourly rate</option>{kind==="contractor"&&<option value="contract_fee">Contract fee</option>}</select></label>
 <label>Agreed amount (CAD)<input style={field} inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);setClassified(false)}}/></label>
 <label><input type="checkbox" checked={classified} onChange={e=>setClassified(e.target.checked)}/> I confirm the employment classification and Ontario agreement details.</label>
 <button type="button" disabled={!classified||!start||!amount||busy} onClick={()=>void configure()}>Save initial compensation</button><p>Initial agreement only. Changes and historical corrections require a separate reviewed workflow.</p></>:<>
 <p>Employment: {context.worker.employment_kind} · Agreement start: {context.worker.start_date}</p>
 {!context.compensation?<p role="alert">No single active agreement covers this full month. No payroll draft can be generated.</p>:<>
 <p>Compensation basis: {context.compensation.basis} · CAD {((context.compensation.annual_salary_cents??context.compensation.hourly_rate_cents??context.compensation.contract_fee_cents??0)/100).toFixed(2)}</p>
 <p>Gross base earnings preview {context.approvalStatus==="approved"?"(approved time)":"(not approved)"}: {context.grossPreviewCents===null?"Not available":"CAD "+(context.grossPreviewCents/100).toFixed(2)}</p>
 {context.worker.employment_kind==="contractor"?<p>Contractor billing is not employee payroll. Contractor bills and tax treatment are not enabled here.</p>:context.approvalStatus!=="approved"?<p>Approve current monthly time before generating payroll drafts.</p>:<>
 <AccountingPayrollOpening key={person+":"+payDate} token={token} language={language} person={person} payDate={payDate} onRecorded={()=>setRevision(n=>n+1)}/>
 <AccountingPayrollShadow key={person+":"+month+":"+payDate+":"+revision} token={token} language={language} person={person} month={month} payDate={payDate} kind={kind} onPrepared={()=>setOperationRevision(n=>n+1)}/>
 {person&&month&&<AccountingPayrollOperation key={person+":"+month} token={token} language={language} person={person} month={month} revision={operationRevision}/>}
 <details key={person+":"+month+":"+payDate}><summary style={{fontWeight:600,cursor:"pointer"}}>{fa?"روش جایگزین: ورود دستی کسورات CRA":"Alternative: manually enter CRA deductions"}</summary>
 <h4>{fa?"کسورات و سهم کارفرما":"Deductions & employer contributions"}</h4>
 <p>{fa?"برای حقوق خودکار نیازی به تکمیل این بخش نیست. این مسیر جداگانه فقط پیش‌نویس می‌سازد و YTD را تغییر نمی‌دهد.":"You do not need this section for automatic payroll. This separate path creates drafts only and does not update YTD."}</p>
 <p>{fa?"ناخالص از قرارداد و کارکرد محاسبه می‌شود. کسورات CRA هنوز به منبع معتبر نیاز دارد؛ مبلغ صفر خودکار وارد نمی‌شود.":"Gross pay is calculated from agreement and approved time. CRA deductions require verified inputs; zeros are never guessed."}</p>
 <p><a href="https://www.canada.ca/en/revenue-agency/services/e-services/digital-services-businesses/payroll-deductions-online-calculator.html" target="_blank" rel="noreferrer">CRA Payroll Deductions Online Calculator (PDOC)</a></p>
 <p>{fa?"مبالغ را از محاسبه معتبر CRA وارد کنید؛ حتی صفر باید صریح وارد شود.":"Enter all amounts from the applicable CRA calculation; enter zero explicitly where applicable."}</p>
 {fields.map(([key,label])=><label key={key}>{label} (CAD)<input style={field} inputMode="decimal" value={deductions[key]??""} onChange={e=>{setDeductions(d=>({...d,[key]:e.target.value}));setReviewed(false)}}/></label>)}
 {(()=>{try{if(context.grossPreviewCents===null||fields.some(([k])=>!deductions[k]?.trim()))return null;const values=Object.fromEntries(fields.map(([k])=>[k,cents(deductions[k])]));const net=context.grossPreviewCents-values.incomeTaxCents-values.cppCents-values.cpp2Cents-values.eiCents;const employer=values.employerCppCents+values.employerCpp2Cents+values.employerEiCents;return <p role="status">{net<0?"Invalid deductions":(fa?"خالص پیش‌بینی‌شده: ":"Net draft preview: ")+"CAD "+(net/100).toFixed(2)+" · "+(fa?"هزینه ناخالص و سهم کارفرما: ":"Gross plus employer contributions: ")+"CAD "+((context.grossPreviewCents+employer)/100).toFixed(2)}</p>}catch{return null}})()}
 <label>{fa?"مرجع محاسبه (بدون اطلاعات محرمانه)":"Calculation reference (no sensitive identifiers)"}<input style={field} maxLength={200} value={reference} onChange={e=>{setReference(e.target.value);setReviewed(false)}}/></label>
 <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> {fa?"تأیید می‌کنم مبالغ پایه و کسورات CRA را بررسی کرده‌ام و اضافه‌کاری، مرخصی یا تعدیلات دیگری برای این پیش‌نویس لازم نیست.":"I confirm the base earnings and CRA amounts are reviewed and no overtime, leave, vacation or other adjustments are needed for this draft."}</label>
 <button type="button" disabled={!reviewed||!person||!month||!payDate||!reference.trim()||fields.some(([k])=>!deductions[k]?.trim())} onClick={()=>void generate(false,true)}>{fa?"تهیه فیش و ذخیره سند حقوق":"Generate pay statement + save payroll journal"}</button> <button type="button" disabled={!reviewed||!person||!month||!payDate||!reference.trim()||fields.some(([k])=>!deductions[k]?.trim())} onClick={()=>void generate()}>{busy?"Generating…":fa?"دانلود پیش‌نویس فیش PDF":"Download draft pay statement PDF"}</button> <button type="button" disabled={!reviewed||!person||!month||!payDate||!reference.trim()||fields.some(([k])=>!deductions[k]?.trim())} onClick={()=>void generate(true)}>Save balanced payroll journal draft</button></details></>}
 </>}
 </>}
 </>)}
 </fieldset>}
 {message&&<p role="status">{message}</p>}
 <p>{fa?"این نسخه اضافه‌کاری، تعدیلات مرخصی و صدور رسمی فیش را پشتیبانی نمی‌کند.":"Overtime, leave, vacation adjustments and official issuance are not yet supported."}</p></section>
}
