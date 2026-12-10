"use client";
import {useEffect,useRef,useState} from "react";
import WaveSandbox from "./WaveSandbox";
type Named={id:string;name:string};
type Local=Named&{code:string;account_class:string};
type Draft={id:string;status:string;wave_invoice_number:string;payload:{customerId:string;productId:string;invoiceDate:string;dueDate:string;description:string;amountCents:number}};
type WaveData={businessName:string;accounts:Named[];customers:Named[];products:Named[];invoices:{id:string;invoiceNumber:string;status:string;title:string}[];localAccounts:Local[];mappings:{account_id:string;wave_account_id:string;consolidation_reason?:string|null}[];drafts:Draft[];writeEnabled:boolean;verified:{accounts:boolean;customers:boolean;products:boolean;invoices:boolean}};
const endpoint="/api/admin/access-manager/accounting/wave-sync";
export default function AccountingWaveSync({token,language,mode}:{token:string;language:"en"|"fa";mode:"sync"|"invoices"}){
 const fa=language==="fa",t=(en:string,f:string)=>fa?f:en;
 const [data,setData]=useState<WaveData|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [capability,setCapability]=useState<any>(null),[checking,setChecking]=useState(false),[capError,setCapError]=useState("");
 const capRequest=useRef<AbortController|null>(null);
 async function checkCapabilities(){
  if(checking||!token)return;capRequest.current?.abort();const c=new AbortController();capRequest.current=c;setChecking(true);setCapability(null);setCapError("");
  try{const r=await fetch("/api/admin/access-manager/accounting/wave-capabilities",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});const b=await r.json();if(!r.ok||b.verification!=="SCHEMA_ONLY_NOT_WRITE_TEST"||b.financialWrites!==0||b.businessName!=="Linkoteq")throw Error(b.error??"schema_unverified");if(!c.signal.aborted)setCapability(b)}
  catch(e){if(!c.signal.aborted)setCapError(e instanceof Error?e.message:"schema_unavailable")}
  finally{if(!c.signal.aborted)setChecking(false)}
 }
 useEffect(()=>{setCapability(null);setCapError("");setChecking(false);return()=>capRequest.current?.abort()},[token]);
 const [local,setLocal]=useState(""),[remote,setRemote]=useState(""),[reason,setReason]=useState("");
 const reused=!!data?.mappings.some(m=>m.wave_account_id===remote);
 const [customerId,setCustomer]=useState(""),[productId,setProduct]=useState(""),[invoiceDate,setDate]=useState(""),[dueDate,setDue]=useState(""),[description,setDescription]=useState(""),[amount,setAmount]=useState(""),[noTax,setNoTax]=useState(false);
 const pending=useRef<{key:string;fingerprint:string}|null>(null),lock=useRef(false),generation=useRef(0);
 async function load(signal?:AbortSignal){
  const g=generation.current;
  const r=await fetch(endpoint,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});
  const b=await r.json();if(!r.ok||b.businessName!=="Linkoteq"||!Array.isArray(b.accounts)||!Array.isArray(b.drafts))throw Error(b.error||"wave_read_failed");
  if(!signal?.aborted&&g===generation.current)setData(b);
 }
 useEffect(()=>{
  const c=new AbortController();generation.current++;setData(null);setMessage("");pending.current=null;setBusy(false);lock.current=false;
  if(token)void load(c.signal).catch(e=>{if(!c.signal.aborted)setMessage(t("Wave workspace unavailable: ","فضای کاری Wave در دسترس نیست: ")+(e instanceof Error?e.message:"request_failed"))});
  return()=>{c.abort();generation.current++;};
 },[token]);
 async function action(body:object,onSuccess?:()=>void){
  if(lock.current||!token)return;lock.current=true;setBusy(true);setMessage("");
  const g=generation.current;
  try{
   const r=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
   const b=await r.json();if(g!==generation.current)return;
   if(!r.ok)throw Error(b.error||b.status||"request_failed");
   setMessage(b.status==="manual_review_required"?t("Manual review required. Matches in returned page: ","بازبینی دستی لازم است. موارد در صفحه بازگشتی: ")+String(b.matches?.length??0):t("Saved: ","ذخیره شد: ")+(b.status||b.draft?.status||"OK"));
   onSuccess?.();await load();
  }catch(e){if(g===generation.current){setMessage(t("Result: ","نتیجه: ")+(e instanceof Error?e.message:"request_failed"));try{await load()}catch{}}}
  finally{if(g===generation.current){lock.current=false;setBusy(false)}}
 }
 function save(){
  if(!/^\d{1,6}(\.\d{1,2})?$/.test(amount.trim())||!noTax)return;
  const [w,f=""]=amount.trim().split(".");
  const payload={customerId,productId,invoiceDate,dueDate,description,amountCents:Number(w)*100+Number(f.padEnd(2,"0"))};
  const fingerprint=JSON.stringify(payload);
  if(pending.current&&pending.current.fingerprint!==fingerprint){setMessage(t("Resolve the previous save before changing the draft.","قبل از تغییر پیش‌نویس، وضعیت ذخیره قبلی را بررسی کنید."));return}
  pending.current??={key:crypto.randomUUID(),fingerprint};
  void action({action:"draft",key:pending.current.key,payload,confirmNoTax:noTax},()=>{pending.current=null;setDescription("");setAmount("");setNoTax(false)});
 }
 const name=(xs:Named[],id:string)=>xs.find(x=>x.id===id)?.name??t("Not in returned page","در صفحه بازگشتی نیست");
 return <section style={{maxWidth:"100%",overflowWrap:"anywhere"}} lang={language}>
  <h3>{mode==="sync"?t("Wave Sync — Linkoteq only","اتصال Wave — فقط لینکوتک"):t("Invoice drafts","پیش‌نویس فاکتورها")}</h3>
  <p>{t("Personal accounts are not selectable. No payment or invoice sending is supported.","حساب شخصی قابل انتخاب نیست. ارسال فاکتور و ثبت پرداخت پشتیبانی نمی‌شود.")}</p>
  <button type="button" disabled={busy||!token} onClick={()=>{setMessage("");void load().catch(e=>setMessage(t("Read failed: ","خواندن ناموفق بود: ")+(e instanceof Error?e.message:"request_failed")))}}>{t("Refresh","به‌روزرسانی")}</button>
  {mode==="sync"&&<section style={{border:"1px solid #aaa",padding:12,borderRadius:8,margin:"12px 0"}}>
   <h4>{t("Verify Wave accounting API capabilities","بررسی قابلیت‌های API حسابداری Wave")}</h4>
   <p>{t("Read-only live schema inspection with the existing server token. No invoices, money transactions, journals or payments are created.","بررسی خواندنی Schema با توکن موجود سرور؛ هیچ فاکتور، تراکنش، سند یا پرداختی ایجاد نمی‌شود.")}</p>
   <button type="button" disabled={checking||!token} onClick={()=>void checkCapabilities()}>{checking?t("Checking…","در حال بررسی…"):t("Check journal & transaction API","بررسی API سند و تراکنش")}</button>
   {capError&&<p role="alert">{t("Inspection failed: ","بررسی ناموفق: ")}{capError}</p>}
   {capability&&<div role="status"><p>{capability.checkedAt} · {capability.mutationNames.length} mutations</p><p>invoiceCreate: {String(capability.invoiceCreatePresent)} · moneyTransactionCreate: {String(capability.moneyTransactionCreatePresent)}</p><p>Classic accounting: {capability.isClassicAccounting===null||capability.isClassicAccounting===undefined?"Unknown":String(capability.isClassicAccounting)}. Money transaction API requires false. Payroll accrual anchor and actual ledger semantics are not verified; use the manual journal worksheet from issued Payroll.</p><p>{t("Journal candidates: ","عملیات احتمالی سند: ")}{capability.journalCandidates.join(", ")||"—"}</p><p>{t("Payroll candidates: ","عملیات احتمالی حقوق: ")}{capability.payrollCandidates.join(", ")||"—"}</p><p>{t("Schema presence alone does not establish write permission or correct accounting semantics.","وجود عملیات در Schema به‌تنهایی مجوز نوشتن یا صحت سند حسابداری را ثابت نمی‌کند.")}</p><details><summary>{t("Technical evidence","شواهد فنی")}</summary><p>Download the technical result for troubleshooting. No financial data was changed.</p><button type="button" onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(capability,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="linkoteq-wave-capabilities.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}}>{t("Download evidence JSON","دانلود نتیجه JSON")}</button></details></div>}
  </section>}
  {mode==="sync"&&<WaveSandbox token={token}/>}
  {message&&<p role="status">{message}</p>}
  {!data?<p>{t("Load Wave data to continue.","برای ادامه داده‌های Wave را دریافت کنید.")}</p>:<>
  <p>{t("Connected to","متصل به")} {data.businessName} · {data.accounts.length} {t("verified accounts","حساب تأییدشده")} · {data.writeEnabled?t("Draft transfer enabled","انتقال پیش‌نویس فعال"):t("Draft transfer disabled","انتقال پیش‌نویس غیرفعال")}</p>
  <p role="status">{t("Read status: ","وضعیت خواندن: ")}{(["accounts","customers","products","invoices"] as const).map(k=>k+": "+(data.verified?.[k]?t("connected","متصل"):t("unavailable","در دسترس نیست"))).join(" · ")}</p>
  {mode==="sync"?<>
    <h4>{t("Account mapping (owner confirmation)","نگاشت حساب‌ها با تأیید مالک")}</h4>
    <p>{t("Match accounts by purpose, not just name. Existing mappings cannot be overwritten here.","حساب‌ها را بر اساس ماهیت انتخاب کنید نه فقط نام. نگاشت موجود از اینجا بازنویسی نمی‌شود.")}</p>
    <label>{t("Linkoteq account","حساب لینکوتک")} <select value={local} onChange={e=>setLocal(e.target.value)}><option value="">—</option>{data.localAccounts.filter(a=>!data.mappings.some(m=>m.account_id===a.id)).map(a=><option key={a.id} value={a.id}>{a.code} {a.name} ({a.account_class})</option>)}</select></label>
    <label>{t("Wave account","حساب Wave")} <select value={remote} onChange={e=>setRemote(e.target.value)}><option value="">—</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name} ({a.id.slice(-10)}) {data.mappings.some(m=>m.wave_account_id===a.id)?" — "+t("Already mapped","قبلاً نگاشت شده"):""}</option>)}</select></label>
    {reused&&<label>{t("Consolidation reason (same revenue or expense group only)","دلیل تجمیع (فقط گروه درآمد یا هزینه همسان)")} <input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label>}
    <button type="button" disabled={busy||!local||!remote||(reused&&reason.trim().length<10)} onClick={()=>{if(window.confirm(t("Confirm account purpose and Wave mapping?","ماهیت حساب و نگاشت به Wave تأیید شود؟")))void action({action:"map",accountId:local,waveAccountId:remote,confirm:true,consolidate:reused,reason:reused?reason:""},()=>{setLocal("");setRemote("");setReason("")})}}>{t("Confirm mapping","تأیید نگاشت")}</button>
    <ul>{data.mappings.map(m=><li key={m.account_id}>{name(data.localAccounts,m.account_id)} → {name(data.accounts,m.wave_account_id)}{m.consolidation_reason?" — "+m.consolidation_reason:""}</li>)}</ul>
    <h4>{t("Wave invoices (returned page only)","فاکتورهای Wave (فقط صفحه دریافتی)")}</h4>{!data.verified?.invoices&&<p role="alert">{t("Invoice read failed; other collections remain usable.","خواندن فاکتورها ناموفق بود؛ سایر اطلاعات قابل استفاده‌اند.")}</p>}
    <ul>{data.invoices.map(i=><li key={i.id}>#{i.invoiceNumber} · {i.status} · {i.title}</li>)}</ul>
    <p>{t("Journal, expense and payroll export remain disabled until their supported Wave operations and reconciliation are verified.","انتقال سند حسابداری، هزینه و حقوق تا تأیید عملیات API و تطبیق غیرفعال است.")}</p>
  </>:<>
    <ol><li>{t("Select an existing customer and sale product.","مشتری و محصول فروش را انتخاب کنید.")}</li><li>{t("Enter dates, description and amount, then save.","تاریخ، شرح و مبلغ را وارد و ذخیره کنید.")}</li><li>{t("Review and approve the local draft. Transfer remains locked until verified.","پیش‌نویس را بازبینی و تأیید کنید. انتقال تا تأیید فنی قفل است.")}</li></ol>
    {(!data.verified?.customers||!data.verified?.products)&&<p role="alert">{t("Customer or product read unavailable. Invoice creation is blocked, not silently populated.","خواندن مشتری یا محصول ناموفق است؛ ایجاد فاکتور مسدود است.")}</p>}
    <p>{t("Single-line CAD draft only. Select existing customer and sale product. Taxable invoices are not supported here.","فقط پیش‌نویس تک‌ردیفی CAD با مشتری و محصول فروش موجود. فاکتور مشمول مالیات پشتیبانی نمی‌شود.")}</p>
    <label>{t("Customer","مشتری")} <select value={customerId} onChange={e=>setCustomer(e.target.value)}><option value="">—</option>{data.customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>{t("Product","محصول")} <select value={productId} onChange={e=>setProduct(e.target.value)}><option value="">—</option>{data.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>{t("Invoice date","تاریخ فاکتور")} <input type="date" value={invoiceDate} onChange={e=>setDate(e.target.value)}/></label>
    <label>{t("Due date","سررسید")} <input type="date" value={dueDate} onChange={e=>setDue(e.target.value)}/></label>
    <label>{t("Description","شرح")} <input maxLength={500} value={description} onChange={e=>setDescription(e.target.value)}/></label>
    <label>{t("Amount CAD","مبلغ CAD")} <input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    <label><input type="checkbox" checked={noTax} onChange={e=>setNoTax(e.target.checked)}/>{t("I confirm no sales tax applies.","تأیید می‌کنم مالیات فروش اعمال نمی‌شود.")}</label>
    <button type="button" disabled={busy||!data.verified?.customers||!data.verified?.products||!customerId||!productId||!invoiceDate||!dueDate||!description.trim()||!amount||!noTax} onClick={save}>{t("Save local draft","ذخیره پیش‌نویس داخلی")}</button>
    <h4>{t("Local drafts","پیش‌نویس‌های داخلی")}</h4>
    {data.drafts.map(d=><article key={d.id} style={{border:"1px solid #aaa",padding:12,marginBottom:8}}>
     <strong>{d.wave_invoice_number} · {d.status}</strong>
     <p>{name(data.customers,d.payload.customerId)} · {name(data.products,d.payload.productId)} · CAD {(d.payload.amountCents/100).toFixed(2)} · {d.payload.invoiceDate} → {d.payload.dueDate}</p><p>{d.payload.description}</p>
     {d.status==="draft"&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm(t("Approve local draft only?","فقط پیش‌نویس داخلی تأیید شود؟")))void action({action:"approve",id:d.id,confirm:true})}}>{t("Approve local draft","تأیید پیش‌نویس داخلی")}</button>}
     {d.status==="approved"&&<button type="button" disabled={busy||!data.writeEnabled} onClick={()=>{if(window.confirm(t("Create one DRAFT in Wave? No send or payment.","یک پیش‌نویس در Wave ایجاد شود؟ بدون ارسال یا پرداخت.")))void action({action:"transfer",id:d.id,confirm:true})}}>{t("Transfer as Wave DRAFT","انتقال به Wave به‌صورت پیش‌نویس")}</button>}
     {["sending","uncertain"].includes(d.status)&&<button type="button" disabled={busy} onClick={()=>void action({action:"reconcile",id:d.id})}>{t("Check only — never retry","فقط بررسی — بدون تکرار")}</button>}
    </article>)}
  </>}
  </>}
 </section>
}
