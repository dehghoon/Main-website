"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import AccountingTimesheet from "./AccountingTimesheet";
import AccountingFoundation from "./AccountingFoundation";
import AccountingPayroll from "./AccountingPayrollQueue";
import AccountingWaveSync from "./AccountingWaveSync";
import styles from "./operations.module.css";

type Probe = { status: string; businessesReturned?: number; upstreamStatus?: number; writeVerified?: boolean };
const messages: Record<string, [string, string]> = {
  business_read_verified: ["Business list read successfully.", "خواندن فهرست شرکت‌ها موفق بود."],
  no_accessible_businesses: ["API responded, but no businesses were returned.", "API پاسخ داد، اما شرکتی برنگرداند."],
  not_configured: ["Wave token is not configured for this deployment.", "توکن Wave برای این نسخه تنظیم نشده است."],
  wave_http_error: ["Wave returned an HTTP error.", "Wave خطای HTTP برگرداند."],
  wave_graphql_error: ["Wave rejected the GraphQL query.", "Wave درخواست GraphQL را نپذیرفت."],
  unexpected_wave_response: ["Wave returned an unexpected response.", "پاسخ Wave غیرمنتظره بود."],
  wave_request_failed: ["The request to Wave failed.", "ارتباط با Wave ناموفق بود."],
  request_failed: ["The connection check is unavailable.", "تست اتصال در دسترس نیست."],
};
function WaveConnection({token, language}: {token: string; language: "en" | "fa"}) {
  const [result, setResult] = useState<Probe | null>(null);
  const [businesses,setBusinesses]=useState<string[]|null>(null);
  const [businessError,setBusinessError]=useState(false);
  const [accountNames,setAccountNames]=useState<string[]|null>(null);
  const [accountStatus,setAccountStatus]=useState("");
  const [selectedBusiness,setSelectedBusiness]=useState("");
  const [accountBusy,setAccountBusy]=useState(false);
  async function readAccounts(){
   if(!businesses||selectedBusiness===""||accountBusy)return;
   setAccountBusy(true);setAccountNames(null);setAccountStatus("");
   try{const params=new URLSearchParams({business:selectedBusiness,name:businesses[Number(selectedBusiness)]});const r=await fetch("/api/admin/access-manager/accounting/wave-businesses?"+params,{headers:{Authorization:"Bearer "+token},cache:"no-store"});const b=await r.json();if(!r.ok||!Array.isArray(b.accounts))throw Error();setAccountNames(b.accounts.map((x:{name:string})=>x.name));setAccountStatus("First page: "+b.accounts.length+" accounts. Read only; mapping not saved.")}catch{setAccountStatus("Account read not verified. Check Wave API access or schema.")}finally{setAccountBusy(false)}
  }
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setResult(null); setBusy(false); setBusinesses(null); setBusinessError(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [token]);
  const fa = language === "fa";
  async function check() {
    if (!token || active.current || accountBusy) return;
    const controller = new AbortController();
    active.current = controller; setBusy(true); setResult(null); setBusinesses(null); setBusinessError(false);setSelectedBusiness("");setAccountNames(null);setAccountStatus("");
    try {
      const response = await fetch("/api/admin/access-manager/accounting/wave-probe", {
        headers: {Authorization: "Bearer " + token}, cache: "no-store", signal: controller.signal,
      });
      const data = await response.json();
      if (active.current !== controller) return;
      if (response.status === 401 || response.status === 403) setResult({status: "request_failed"});
      else setResult({status: typeof data.status === "string" ? data.status : "request_failed",
        businessesReturned: data.businessesReturned, upstreamStatus: data.upstreamStatus});
      if(data.status==="business_read_verified"){
        try{
          const list=await fetch("/api/admin/access-manager/accounting/wave-businesses",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
          const b=await list.json();
          if(!list.ok||!Array.isArray(b.businesses)||!b.businesses.every((x:any)=>typeof x.name==="string"))throw Error();
          if(active.current===controller)setBusinesses(b.businesses.map((x:any)=>x.name));
        }catch{if(active.current===controller&&!controller.signal.aborted)setBusinessError(true);}
      }
    } catch {
      if (active.current === controller && !controller.signal.aborted) setResult({status: "request_failed"});
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }
  return <section lang={language} style={{maxWidth: "100%", overflowWrap:"anywhere"}}>
    <h2>{fa ? "حسابداری" : "Accounting"}</h2>
    <h3>{fa ? "اتصال Wave — آزمایش اولیه" : "Wave connection — initial check"}</h3>
    <p>{fa ? "این آزمایش فقط فهرست شرکت‌ها را می‌خواند و هیچ فاکتور یا تراکنشی ثبت نمی‌کند." : "This test reads the business list only. It creates no invoices or transactions."}</p>
    <button type="button" disabled={busy || !token} onClick={() => void check()} style={{minHeight:44,maxWidth:"100%"}}>{busy ? (fa ? "در حال بررسی…" : "Checking…") : (fa ? "تست اتصال Wave" : "Test Wave connection")}</button>
    {result && <div role="status" style={{marginTop:12}}>
      <strong>{(messages[result.status] ?? messages.request_failed)[fa ? 1 : 0]}</strong>
      {typeof result.businessesReturned === "number" && <p>{fa ? "تعداد شرکت‌های بازگشتی (حداکثر ۱۰): " : "Businesses returned (up to 10): "}{result.businessesReturned}</p>}
      {typeof result.upstreamStatus === "number" && <p>HTTP {result.upstreamStatus}</p>}
    </div>}
    {businesses&&<><h4>{fa?"شرکت‌های قابل دسترسی در Wave":"Accessible Wave businesses"}</h4><label>{fa?"انتخاب شرکت":"Select business"}<select value={selectedBusiness} disabled={accountBusy} onChange={e=>{setSelectedBusiness(e.target.value);setAccountNames(null);setAccountStatus("")}}><option value="">Choose Wave business</option>{businesses.map((name,i)=><option value={i} key={i}>{name}</option>)}</select></label><button type="button" disabled={selectedBusiness===""||accountBusy||busy} onClick={()=>void readAccounts()}>{fa?"خواندن حساب‌های Wave":"Read Wave accounts"}</button>{accountStatus&&<p role="status">{accountStatus}</p>}{accountNames&&<ul>{accountNames.map((name,i)=><li key={i}>{name}</li>)}</ul>}</>}
    {businessError&&<p role="alert">{fa?"خواندن نام شرکت‌ها ناموفق بود.":"Unable to read business names."}</p>}
    <h4>{fa?"گردش ارتباط حسابداری":"Accounting integration workflow"}</h4>
    <ol><li>{fa?"ثبت پیش‌نویس سند و پیوست در Linkoteq":"Create journal draft and receipt in Linkoteq"}</li><li>{fa?"تأیید Business صحیح و نگاشت حساب‌ها (هنوز فعال نیست)":"Confirm Wave business and map accounts (not enabled)"}</li><li>{fa?"تأیید سند و انتقال به Wave (غیرفعال)":"Approve and transfer to Wave (disabled)"}</li><li>{fa?"تطبیق نتیجه با دفتر Wave (غیرفعال)":"Reconcile with Wave ledger (disabled)"}</li></ol>
    <p>{fa?"اتصال فعلاً فقط خواندنی است. حساب‌های مالی، فاکتورها، مجوز نوشتن و وضعیت پلن هنوز آزمایش نشده‌اند.":"Connection is read-only. Financial accounts, invoices, write permission and plan eligibility have not yet been tested."}</p>
    <p><a href="https://my.waveapps.com/" target="_blank" rel="noreferrer">{fa?"باز کردن Wave":"Open Wave"}</a></p>
  </section>;
}

const sections = [
  ["Overview","نمای کلی"],["Documents","اسناد مالی"],["Timesheet Costing","هزینه ساعات کاری"],
  ["Subscriptions","اشتراک‌ها"],["Hardware and Assets","تجهیزات و دارایی‌ها"],["Invoices","فاکتورها"],
  ["Wave Sync","اتصال Wave"],["Reports","گزارش‌ها"],["Settings","تنظیمات"],["Chart of Accounts","کدینگ حساب‌ها"],["Payroll","حقوق و دستمزد"],["Employees","کارکنان"]
] as const;
export default function AccountingWaveProbe({token,language,initialSection=0,onEmployeesOpen,renderEmployees}:{token:string;language:"en"|"fa";initialSection?:number;onEmployeesOpen?:()=>void;renderEmployees?:(person:string)=>ReactNode}){
  const [section,setSection]=useState(initialSection);
  const [employeeTarget,setEmployeeTarget]=useState("");
  useEffect(()=>{if(initialSection===11)onEmployeesOpen?.()},[]);
  const [payrollTarget,setPayrollTarget]=useState<{person:string;month:string}|null>(null);
  const fa=language==="fa";
  const descriptions:Record<number,[string,string]>={
    1:["Accounting documents, receipts, approval and posting are not enabled yet.","اسناد مالی، رسیدها، تأیید و ثبت نهایی هنوز فعال نیستند."],
    3:["Recurring subscription records and renewal reminders are not enabled yet.","ثبت اشتراک‌های دوره‌ای و یادآوری تمدید هنوز فعال نیست."],
    4:["Asset register and hardware purchases are not enabled yet.","ثبت تجهیزات و دارایی‌ها هنوز فعال نیست."],
    5:["Draft invoice creation and reconciliation are not enabled yet.","ایجاد پیش‌نویس فاکتور و تطبیق پرداخت هنوز فعال نیست."],
    7:["Financial reports need verified account mappings, approved time and cost rates.","گزارش مالی به نگاشت حساب‌ها، ساعات تأییدشده و نرخ هزینه نیاز دارد."],
    8:["Accounting roles, tax settings and approval rules require approved database changes.","نقش‌های حسابداری، مالیات و قواعد تأیید به تغییرات مصوب دیتابیس نیاز دارند."]
  };
  return <section lang={language} className={styles.accountingWorkspace}>
    <h2>{fa?"حسابداری":"Accounting"}</h2>
    <nav aria-label={fa?"بخش‌های حسابداری":"Accounting sections"} className={styles.accountingNav}>
      {sections.map((s,i)=><button key={s[0]} type="button" aria-pressed={i===section} onClick={()=>{setSection(i);if(i===11){setEmployeeTarget("");onEmployeesOpen?.()}}}>{s[fa?1:0]}</button>)}
    </nav>
    {section===0?<><div className={styles.accountingActions}><button className={styles.accountingPrimary} type="button" onClick={()=>setSection(1)}>{fa?"ثبت هزینه یا سند جدید":"New expense or journal"}</button><button type="button" onClick={()=>setSection(5)}>{fa?"فاکتور فروش جدید":"New sales invoice"}</button><button type="button" onClick={()=>setSection(10)}>{fa?"حقوق و فیش حقوقی":"Payroll & pay statements"}</button><button type="button" onClick={()=>setSection(6)}>{fa?"اتصال Wave":"Wave connection"}</button><button type="button" onClick={()=>setSection(9)}>{fa?"کدینگ حساب‌ها":"Chart of accounts"}</button></div><p>{fa?"برای فروش، فاکتور جدید؛ برای هزینه، خرید، پرداخت یا رسید، سند جدید؛ برای حقوق، فیش و سند حقوق را انتخاب کنید. هر مسیر پیش‌نویس تهیه می‌کند و پرداخت یا انتقال خودکار انجام نمی‌دهد.":"Choose New sales invoice for customer billing; New expense or journal for purchases, receipts or payments; Payroll for pay statement and journal. These workflows create drafts, not payments or automatic posting."}</p><AccountingTimesheet token={token} language={language} overview/><p>{fa?"موجودی نقدی، فاکتورهای پرداخت‌نشده و هزینه‌ها هنوز از Wave خوانده نشده‌اند.":"Cash balances, unpaid invoices and expenses have not been read from Wave yet."}</p><button type="button" onClick={()=>setSection(2)}>{fa?"جزئیات ساعات کاری":"View time entries"}</button></>:section===2?<AccountingTimesheet token={token} language={language} onPayroll={(person,month)=>{setPayrollTarget({person,month});setSection(10)}}/>:section===6?<AccountingWaveSync key="sync" token={token} language={language} mode="sync"/>:section===5?<AccountingWaveSync key="invoices" token={token} language={language} mode="invoices"/>:section===1?<AccountingFoundation key="journal" token={token} language={language} mode="journal"/>:section===9?<AccountingFoundation key="chart" token={token} language={language} mode="chart"/>:section===10?<AccountingPayroll token={token} language={language} initialPerson={payrollTarget?.person} initialMonth={payrollTarget?.month} onEmployeeSetup={person=>{setEmployeeTarget(person);onEmployeesOpen?.();setSection(11)}}/>:section===11?<>{renderEmployees?.(employeeTarget)}</>:<div><h3>{sections[section][fa?1:0]}</h3><p role="status">{descriptions[section]?.[fa?1:0]}</p></div>}
  </section>;
}
