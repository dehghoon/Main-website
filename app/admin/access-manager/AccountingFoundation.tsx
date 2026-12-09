"use client";
import {useState,useEffect,useRef} from "react";
import {validateJournal,monthlySalaryGross,type JournalLine} from "@/lib/command-center/accounting/ledger";
import AccountingCatalog from "./AccountingCatalog";
import {suggestConfiguredJournal} from "@/lib/command-center/accounting/automatic";
const money=(c:number)=>(c/100).toFixed(2);
function cents(s:string):number {
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(s.trim()))throw Error("invalid_amount");
 const [whole,decimal=""]=s.trim().split(".");
 return Number(whole)*100+Number(decimal.padEnd(2,"0"));
}
const blank=()=>({accountCode:"",debit:"",credit:""});
type DbTemplate={id:string;code:string;label:string;debit_account_id:string;credit_account_id:string;tax_mode:"none"|"collected"|"recoverable";is_active:boolean};
type DbAccount={id:string;code:string;name:string;account_class:string;account_group:string;normal_balance:string;is_active:boolean;is_postable:boolean};
export default function AccountingFoundation({language,mode,token}:{language:"en"|"fa";mode:"chart"|"journal"|"payroll";token:string}){
 const [accounts,setAccounts]=useState<DbAccount[]|null>(null);
 const [chartError,setChartError]=useState(false);
 const [templates,setTemplates]=useState<DbTemplate[]>([]);
 const [catalogError,setCatalogError]=useState(false);
 const [catalogRevision,setCatalogRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setAccounts(null);setChartError(false);setTemplates([]);setCatalogError(false);
  if(mode==="payroll"||!token)return;
  async function load(){
   try{
    const response=await fetch("/api/admin/access-manager/accounting/accounts",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("chart_unavailable");
    const body=await response.json();
    if(!Array.isArray(body.accounts)||body.accounts.length!==body.count||body.source!=="database")throw Error("chart_invalid");
    if(!controller.signal.aborted)setAccounts(body.accounts);
    try{const t=await fetch("/api/admin/access-manager/accounting/catalog",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});const b=await t.json();if(!t.ok||!Array.isArray(b.templates))throw Error();if(!controller.signal.aborted)setTemplates(b.templates)}catch{if(!controller.signal.aborted)setCatalogError(true)}
   }catch{if(!controller.signal.aborted)setChartError(true);}
  }
  void load();return()=>controller.abort();
 },[token,mode,catalogRevision]);
 const fa=language==="fa";
 const [date,setDate]=useState("");
 const [description,setDescription]=useState("");
 const [currency,setCurrency]=useState<"CAD"|"USD">("CAD");
 const [rows,setRows]=useState([blank(),blank()]);
 const [template,setTemplate]=useState(""); const [baseAmount,setBaseAmount]=useState(""); const [tax,setTax]=useState("0");
 const [checked,setChecked]=useState<string|null>(null);
 const [saved,setSaved]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [documents,setDocuments]=useState<{id:string;document_date:string;description:string;currency:string;status:string;accounting_lines:{debit_cents:number;credit_cents:number}[];accounting_attachments:{id:string;original_filename:string;review_status:string;upload_state:string}[]}[]|null>(null);
 const [listError,setListError]=useState(false);
 const [attachmentFiles,setAttachmentFiles]=useState<Record<string,File|undefined>>({});
 const [uploadBusy,setUploadBusy]=useState<string|null>(null);
 const [uploadMessage,setUploadMessage]=useState<Record<string,string>>({});
 async function upload(documentId:string){
  const file=attachmentFiles[documentId];
  if(!file||uploadBusy)return;
  if(file.size>3*1024*1024){setUploadMessage(m=>({...m,[documentId]:fa?"حداکثر اندازه فایل ۳ مگابایت است.":"Maximum file size is 3 MB."}));return}
  setUploadBusy(documentId);
  try{
   const form=new FormData();form.append("documentId",documentId);form.append("file",file);
   const r=await fetch("/api/admin/access-manager/accounting/attachments",{method:"POST",headers:{Authorization:"Bearer "+token},body:form});
   const b=await r.json();
   if(!r.ok||b.uploadState!=="stored"||b.reviewStatus!=="quarantined")throw Error();
   setUploadMessage(m=>({...m,[documentId]:fa?"فایل در فضای خصوصی قرنطینه ذخیره شد.":"File stored in private quarantine."}));
   setAttachmentFiles(m=>({...m,[documentId]:undefined}));setRefresh(n=>n+1);
  }catch{setUploadMessage(m=>({...m,[documentId]:fa?"آپلود تأیید نشد؛ همان فایل را دوباره امتحان کنید.":"Upload not confirmed; retry the same file."}))}
  finally{setUploadBusy(null)}
 }

 const [refresh,setRefresh]=useState(0);
 const attempt=useRef<{key:string;fingerprint:string}|null>(null);
 useEffect(()=>{
  if(mode!=="journal"||!token)return;
  const controller=new AbortController();
  setDocuments(null);setListError(false);
  async function load(){
   try{const r=await fetch("/api/admin/access-manager/accounting/documents",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});const b=await r.json();if(!r.ok||!Array.isArray(b.documents))throw Error();if(!controller.signal.aborted)setDocuments(b.documents)}
   catch{if(!controller.signal.aborted)setListError(true)}
  }
  void load();return()=>controller.abort();
 },[mode,token,refresh]);
 function draftLines():JournalLine[]{return rows.map(r=>({accountCode:r.accountCode,debitCents:cents(r.debit||"0"),creditCents:cents(r.credit||"0")}))}
 async function save(){
  if(busy||saved||!token)return;
  setBusy(true);setChecked(null);
  try{
   if(currency!=="CAD")throw Error("CAD only");
   const lines=draftLines();
   validateJournal({date,description,currency,lines},new Set(accounts?.filter(a=>a.is_active&&a.is_postable).map(a=>a.code)));
   const payload={date,description:description.trim(),currency,lines:lines.map(l=>({code:l.accountCode,debit:l.debitCents,credit:l.creditCents}))};
   const fingerprint=JSON.stringify(payload);
   if(attempt.current&&attempt.current.fingerprint!==fingerprint){setChecked(fa?"ابتدا نتیجه تلاش قبلی را با همان اطلاعات بررسی کنید.":"Retry the unchanged draft first to resolve the previous attempt.");return}
   if(!attempt.current)attempt.current={key:crypto.randomUUID(),fingerprint};
   const response=await fetch("/api/admin/access-manager/accounting/documents",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({...payload,key:attempt.current.key})});
   const b=await response.json();
   if(!response.ok||b.status!=="draft"||typeof b.id!=="string"){
    if(response.status===400){attempt.current=null;setChecked(fa?"سند نامعتبر یا دوره بسته است.":"Draft invalid or period locked.");return}
    throw Error("save_failed")
   }
   setSaved(b.id);setChecked(fa?"پیش‌نویس در دیتابیس ذخیره شد.":"Draft saved to database.");setRefresh(n=>n+1);
  }catch{setChecked(fa?"ذخیره تأیید نشد؛ همان اطلاعات را دوباره امتحان کنید.":"Save not confirmed; retry the unchanged information.")}
  finally{setBusy(false)}
 }
 function newDraft(){attempt.current=null;setSaved(null);setRows([blank(),blank()]);setDate("");setDescription("");setChecked(null);}

 const [annual,setAnnual]=useState("");
 const [kind,setKind]=useState("full_time");
 const [gross,setGross]=useState<number|null>(null);
 const [salaryError,setSalaryError]=useState(false);
 const field={display:"block",width:"100%",maxWidth:"100%",boxSizing:"border-box" as const};
 function edit(i:number,key:keyof ReturnType<typeof blank>,value:string){
  setChecked(null);setRows(r=>r.map((row,j)=>i===j?{...row,[key]:value}:row));
 }
 if(mode!=="payroll"&&!accounts)return <p role={chartError?"alert":"status"}>{chartError?(fa?"کدینگ دیتابیس در دسترس نیست.":"Database chart is unavailable."):(fa?"در حال خواندن حساب‌ها…":"Loading accounts…")}</p>;
 if(mode==="chart")return <AccountingCatalog token={token} language={language} accounts={accounts!} templates={templates} catalogError={catalogError} onRefresh={()=>setCatalogRevision(n=>n+1)}/>;
 if(mode==="payroll")return <section><h3>{fa?"پیش‌نمایش حقوق ماهانه":"Monthly salary preview"}</h3><label>{fa?"نوع همکاری":"Employment type"}<select style={field} value={kind} onChange={e=>{setKind(e.target.value);setGross(null);setSalaryError(false)}}><option value="full_time">Full-time employee</option><option value="part_time">Part-time employee</option><option value="contractor">Independent contractor</option></select></label>{kind==="contractor"?<p>{fa?"پیمانکار مستقل واقعی از مسیر صورتحساب پیمانکار و حساب پرداختنی ثبت می‌شود؛ وضعیت طبقه‌بندی و استثناهای قانونی باید بررسی شوند.":"Genuine independent contractors use vendor invoices/accounts payable. Classification and statutory exceptions must be reviewed."}</p>:<><label>{fa?"حقوق سالانه توافق‌شده (CAD)":"Agreed annual salary (CAD)"}<input style={field} inputMode="decimal" value={annual} onChange={e=>{setAnnual(e.target.value);setGross(null);setSalaryError(false)}}/></label><button type="button" onClick={()=>{try{setGross(monthlySalaryGross(cents(annual)));setSalaryError(false)}catch{setGross(null);setSalaryError(true)}}}>{fa?"محاسبه ناخالص ماه کامل":"Calculate full-month gross"}</button>{salaryError&&<p role="alert">Invalid annual salary.</p>}{gross!==null&&<p role="status">CAD {money(gross)} — {fa?"ناخالص قبل از کسورات":"gross before deductions"}</p>}<p>{fa?"این پیش‌نمایش برای ماه کامل و حقوق ثابت است. کسورات CRA، تعطیلات، اضافه‌کاری، مرخصی، تعدیل و فیش نهایی هنوز فعال نیستند.":"Full-month fixed-salary preview only. CRA deductions, holiday/overtime/vacation, adjustments and final pay statements are not enabled."}</p></>}</section>;
 return <section><h3>{fa?"پیش‌نویس سند دوطرفه":"Double-entry journal draft"}</h3><p>{fa?"ذخیره پیش‌نویس CAD فعال است؛ ثبت نهایی و انتقال به Wave غیرفعال است.":"CAD draft saving is available; final posting and Wave transfer are disabled."}</p>
 <fieldset disabled={busy||!!saved||!!attempt.current} style={{border:0,padding:0,minWidth:0}}><h4>{fa?"پیشنهاد خودکار سند":"Automatic journal suggestion"}</h4><label>{fa?"نوع عملیات":"Transaction type"}<select style={field} value={template} onChange={e=>setTemplate(e.target.value)}><option value="">Manual journal</option>{templates.filter(t=>t.is_active&&accounts!.some(a=>a.id===t.debit_account_id&&a.is_active&&a.is_postable)&&accounts!.some(a=>a.id===t.credit_account_id&&a.is_active&&a.is_postable)).map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>{catalogError&&<p role="alert">Transaction types unavailable; manual journals remain available.</p>}{template&&<><label>Amount before tax (CAD)<input style={field} inputMode="decimal" value={baseAmount} onChange={e=>setBaseAmount(e.target.value)}/></label><label>Confirmed GST/HST (CAD)<input style={field} inputMode="decimal" value={tax} onChange={e=>setTax(e.target.value)}/></label><p>Enter only verified collected or recoverable tax; zero if none. Review accounts before saving.</p><button type="button" onClick={()=>{try{const t=templates.find(x=>x.id===template&&x.is_active);if(!t)throw Error();const debit=accounts!.find(a=>a.id===t.debit_account_id&&a.is_active&&a.is_postable),credit=accounts!.find(a=>a.id===t.credit_account_id&&a.is_active&&a.is_postable);if(!debit||!credit)throw Error();const lines=suggestConfiguredJournal(debit.code,credit.code,t.tax_mode,cents(baseAmount),cents(tax));if(lines.some(l=>!accounts!.some(a=>a.code===l.accountCode&&a.is_active&&a.is_postable)))throw Error();setRows(lines.map(l=>({accountCode:l.accountCode,debit:l.debitCents?money(l.debitCents):"",credit:l.creditCents?money(l.creditCents):""})));setChecked(null)}catch{setChecked("Invalid amount, tax or inactive account.")}}}>Suggest debit / credit</button></>}<label>{fa?"تاریخ":"Date"}<input style={field} type="date" value={date} onChange={e=>{setDate(e.target.value);setChecked(null)}}/></label><label>{fa?"شرح":"Description"}<input style={field} value={description} onChange={e=>{setDescription(e.target.value);setChecked(null)}}/></label><label>{fa?"ارز":"Currency"}<select style={field} value={currency} onChange={e=>{setCurrency(e.target.value as "CAD"|"USD");setChecked(null)}}><option>CAD</option><option disabled>USD</option></select></label>
 {rows.map((row,i)=><fieldset key={i} style={{border:"1px solid #ccd8e0",borderRadius:8,minWidth:0,margin:"10px 0"}}><legend>{fa?"ردیف":"Line"} {i+1}</legend><label>{fa?"حساب":"Account"}<select style={field} value={row.accountCode} onChange={e=>edit(i,"accountCode",e.target.value)}><option value="">Select account</option>{accounts!.filter(a=>a.is_active&&a.is_postable).map(a=><option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}</select></label><label>{fa?"بدهکار":"Debit"}<input style={field} inputMode="decimal" value={row.debit} onChange={e=>edit(i,"debit",e.target.value)}/></label><label>{fa?"بستانکار":"Credit"}<input style={field} inputMode="decimal" value={row.credit} onChange={e=>edit(i,"credit",e.target.value)}/></label>{rows.length>2&&<button type="button" onClick={()=>{setRows(r=>r.filter((_,j)=>j!==i));setChecked(null)}}>Remove</button>}</fieldset>)}
 <p role="status">{(()=>{try{const d=rows.reduce((s,r)=>s+cents(r.debit||"0"),0),cr=rows.reduce((s,r)=>s+cents(r.credit||"0"),0);return "Debit: CAD "+money(d)+" | Credit: CAD "+money(cr)+" | Difference: CAD "+money(d-cr)}catch{return "Invalid amounts"}})()}</p>
 <button type="button" onClick={()=>{setRows(r=>[...r,blank()]);setChecked(null)}}>{fa?"افزودن ردیف":"Add line"}</button> <button type="button" onClick={()=>{try{const lines:JournalLine[]=rows.map(r=>({accountCode:r.accountCode,debitCents:cents(r.debit||"0"),creditCents:cents(r.credit||"0")}));const totals=validateJournal({date,description,currency,lines},new Set(accounts?.filter(a=>a.is_active&&a.is_postable).map(a=>a.code)));setChecked((fa?"سند متوازن است: ":"Balanced draft: ")+currency+" "+money(totals.debitCents))}catch{setChecked(fa?"اطلاعات نامعتبر یا سند نامتوازن است.":"Invalid or unbalanced journal.")}}}>{fa?"کنترل سند":"Validate draft"}</button></fieldset>
 <button type="button" disabled={busy||!!saved} onClick={()=>void save()}>{busy?(fa?"در حال ذخیره…":"Saving…"):(fa?"ذخیره پیش‌نویس":"Save draft")}</button>
 {saved&&<button type="button" onClick={newDraft}>{fa?"سند جدید":"New draft"}</button>}
 {checked&&<p role="status">{checked}</p>}
 <h4>{fa?"اسناد ذخیره‌شده":"Saved drafts"}</h4><button type="button" onClick={()=>setRefresh(n=>n+1)}>{fa?"بروزرسانی":"Refresh drafts"}</button>
 {listError?<p role="alert">{fa?"خواندن اسناد ناموفق بود.":"Unable to load saved drafts."}</p>:!documents?<p role="status">Loading…</p>:documents.length===0?<p>{fa?"هنوز سندی ذخیره نشده است.":"No saved drafts yet."}</p>:documents.map(d=><article key={d.id} style={{border:"1px solid #ccd8e0",padding:12,borderRadius:8,margin:"8px 0",overflowWrap:"anywhere"}}><strong>{d.description}</strong><p>{d.document_date} · {d.status} · {d.currency} {money(d.accounting_lines.reduce((sum,l)=>sum+Number(l.debit_cents),0))}</p>
 {d.accounting_attachments.map(a=><p key={a.id}>{a.original_filename} · {a.upload_state==="stored"?(fa?"ذخیره‌شده":"Stored"):(fa?"در انتظار تکمیل":"Pending upload")} · {a.review_status}</p>)}
 {d.status==="draft"&&<><label>{fa?"پیوست PDF، JPG یا PNG (حداکثر ۳ مگابایت)":"Attach PDF, JPG or PNG (max 3 MB)"}<input type="file" accept="application/pdf,image/jpeg,image/png" style={field} disabled={!!uploadBusy} onChange={e=>setAttachmentFiles(m=>({...m,[d.id]:e.target.files?.[0]}))}/></label><button type="button" disabled={!attachmentFiles[d.id]||!!uploadBusy} onClick={()=>void upload(d.id)}>{uploadBusy===d.id?(fa?"در حال آپلود…":"Uploading…"):(fa?"آپلود خصوصی":"Upload privately")}</button></>}
 {uploadMessage[d.id]&&<p role="status">{uploadMessage[d.id]}</p>}
 </article>)}
 <p>{fa?"حداکثر ۱۰۰ سند اخیر نمایش داده می‌شود.":"Showing up to 100 most recent drafts."}</p>
 </section>;
}
