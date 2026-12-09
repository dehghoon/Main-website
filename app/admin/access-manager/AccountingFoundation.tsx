"use client";
import {useState} from "react";
import {chartOfAccounts,validateJournal,monthlySalaryGross,type JournalLine} from "@/lib/command-center/accounting/ledger";
const money=(c:number)=>(c/100).toFixed(2);
function cents(s:string):number {
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(s.trim()))throw Error("invalid_amount");
 const [whole,decimal=""]=s.trim().split(".");
 return Number(whole)*100+Number(decimal.padEnd(2,"0"));
}
const blank=()=>({accountCode:"",debit:"",credit:""});
export default function AccountingFoundation({language,mode}:{language:"en"|"fa";mode:"chart"|"journal"|"payroll"}){
 const fa=language==="fa";
 const [date,setDate]=useState("");
 const [description,setDescription]=useState("");
 const [currency,setCurrency]=useState<"CAD"|"USD">("CAD");
 const [rows,setRows]=useState([blank(),blank()]);
 const [checked,setChecked]=useState<string|null>(null);
 const [annual,setAnnual]=useState("");
 const [kind,setKind]=useState("full_time");
 const [gross,setGross]=useState<number|null>(null);
 const [salaryError,setSalaryError]=useState(false);
 const field={display:"block",width:"100%",maxWidth:"100%",boxSizing:"border-box" as const};
 function edit(i:number,key:keyof ReturnType<typeof blank>,value:string){
  setChecked(null);setRows(r=>r.map((row,j)=>i===j?{...row,[key]:value}:row));
 }
 if(mode==="chart")return <section><h3>{fa?"کدینگ پیشنهادی حساب‌ها":"Proposed chart of accounts"}</h3><p>{fa?"الگوی اولیه؛ هنوز در دیتابیس یا Wave ثبت نشده است.":"Initial template; not yet persisted or mapped to Wave."}</p>{Array.from(new Set(chartOfAccounts.map(a=>a.group))).map(group=><details key={group} style={{margin:"12px 0"}}><summary>{group}</summary>{chartOfAccounts.filter(a=>a.group===group).map(a=><p key={a.code}>{a.code} — {a.name}</p>)}</details>)}</section>;
 if(mode==="payroll")return <section><h3>{fa?"پیش‌نمایش حقوق ماهانه":"Monthly salary preview"}</h3><label>{fa?"نوع همکاری":"Employment type"}<select style={field} value={kind} onChange={e=>{setKind(e.target.value);setGross(null);setSalaryError(false)}}><option value="full_time">Full-time employee</option><option value="part_time">Part-time employee</option><option value="contractor">Independent contractor</option></select></label>{kind==="contractor"?<p>{fa?"پیمانکار مستقل واقعی از مسیر صورتحساب پیمانکار و حساب پرداختنی ثبت می‌شود؛ وضعیت طبقه‌بندی و استثناهای قانونی باید بررسی شوند.":"Genuine independent contractors use vendor invoices/accounts payable. Classification and statutory exceptions must be reviewed."}</p>:<><label>{fa?"حقوق سالانه توافق‌شده (CAD)":"Agreed annual salary (CAD)"}<input style={field} inputMode="decimal" value={annual} onChange={e=>{setAnnual(e.target.value);setGross(null);setSalaryError(false)}}/></label><button type="button" onClick={()=>{try{setGross(monthlySalaryGross(cents(annual)));setSalaryError(false)}catch{setGross(null);setSalaryError(true)}}}>{fa?"محاسبه ناخالص ماه کامل":"Calculate full-month gross"}</button>{salaryError&&<p role="alert">Invalid annual salary.</p>}{gross!==null&&<p role="status">CAD {money(gross)} — {fa?"ناخالص قبل از کسورات":"gross before deductions"}</p>}<p>{fa?"این پیش‌نمایش برای ماه کامل و حقوق ثابت است. کسورات CRA، تعطیلات، اضافه‌کاری، مرخصی، تعدیل و فیش نهایی هنوز فعال نیستند.":"Full-month fixed-salary preview only. CRA deductions, holiday/overtime/vacation, adjustments and final pay statements are not enabled."}</p></>}</section>;
 return <section><h3>{fa?"پیش‌نویس سند دوطرفه":"Double-entry journal draft"}</h3><p>{fa?"فقط کنترل توازن؛ ذخیره، آپلود رسید و ثبت نهایی هنوز فعال نیست.":"Balance validation only; saving, receipt upload and posting are not enabled."}</p>
 <label>{fa?"تاریخ":"Date"}<input style={field} type="date" value={date} onChange={e=>{setDate(e.target.value);setChecked(null)}}/></label><label>{fa?"شرح":"Description"}<input style={field} value={description} onChange={e=>{setDescription(e.target.value);setChecked(null)}}/></label><label>{fa?"ارز":"Currency"}<select style={field} value={currency} onChange={e=>{setCurrency(e.target.value as "CAD"|"USD");setChecked(null)}}><option>CAD</option><option>USD</option></select></label>
 {rows.map((row,i)=><fieldset key={i} style={{border:"1px solid #ccd8e0",borderRadius:8,minWidth:0,margin:"10px 0"}}><legend>{fa?"ردیف":"Line"} {i+1}</legend><label>{fa?"حساب":"Account"}<select style={field} value={row.accountCode} onChange={e=>edit(i,"accountCode",e.target.value)}><option value="">Select account</option>{chartOfAccounts.map(a=><option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}</select></label><label>{fa?"بدهکار":"Debit"}<input style={field} inputMode="decimal" value={row.debit} onChange={e=>edit(i,"debit",e.target.value)}/></label><label>{fa?"بستانکار":"Credit"}<input style={field} inputMode="decimal" value={row.credit} onChange={e=>edit(i,"credit",e.target.value)}/></label>{rows.length>2&&<button type="button" onClick={()=>{setRows(r=>r.filter((_,j)=>j!==i));setChecked(null)}}>Remove</button>}</fieldset>)}
 <button type="button" onClick={()=>{setRows(r=>[...r,blank()]);setChecked(null)}}>{fa?"افزودن ردیف":"Add line"}</button> <button type="button" onClick={()=>{try{const lines:JournalLine[]=rows.map(r=>({accountCode:r.accountCode,debitCents:cents(r.debit||"0"),creditCents:cents(r.credit||"0")}));const totals=validateJournal({date,description,currency,lines});setChecked((fa?"سند متوازن است: ":"Balanced draft: ")+currency+" "+money(totals.debitCents))}catch{setChecked(fa?"اطلاعات نامعتبر یا سند نامتوازن است.":"Invalid or unbalanced journal.")}}}>{fa?"کنترل سند":"Validate draft"}</button>{checked&&<p role="status">{checked}</p>}
 </section>;
}
