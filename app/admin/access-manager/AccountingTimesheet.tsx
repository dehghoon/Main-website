"use client";
import { useEffect, useState } from "react";
type Data = {
  summary:{profileCount:number;visibleEntryCount:number;loggedMinutes:number;peopleWithEntries:number;approvalStatus:string};
  people:{userId:string;fullName:string;minutes:number;entryCount:number}[];
  entries:{id:string;userId:string;workDate:string;minutes:number}[];
};
export default function AccountingTimesheet({token,language,overview=false,onPayroll}:{token:string;language:"en"|"fa";overview?:boolean;onPayroll?:(person:string,month:string)=>void}){
  const [data,setData]=useState<Data|null>(null);
  const [error,setError]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [month,setMonth]=useState("");
  const [person,setPerson]=useState("");
  const fa=language==="fa";
  useEffect(()=>{
    const controller=new AbortController();
    setData(null);setError(false);
    if(!token)return;
    async function load(){
      try {
        const response=await fetch("/api/admin/access-manager/timesheet",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
        if(!response.ok)throw Error("read_failed");
        const result=await response.json();
        if(!controller.signal.aborted)setData(result);
      }catch{if(!controller.signal.aborted)setError(true);}
    }
    void load();return()=>controller.abort();
  },[token,refresh]);
  const rows=(data?.entries??[]).filter(e=>(!month||e.workDate.startsWith(month))&&(!person||e.userId===person));
  const months=Array.from(new Set((data?.entries??[]).map(e=>e.workDate.slice(0,7)))).sort().reverse();
  const names=new Map((data?.people??[]).map(p=>[p.userId,p.fullName]));
  const total=rows.reduce((sum,e)=>sum+e.minutes,0);
  const hours=(minutes:number)=>(minutes/60).toFixed(2);
  const card={border:"1px solid #d3dedb",borderRadius:12,padding:12,minWidth:0,overflowWrap:"anywhere" as const};
  return <section>
    <h3>{fa?"ساعات ثبت‌شده واقعی":"Actual logged time"}</h3>
    <button type="button" onClick={()=>setRefresh(n=>n+1)} style={{minHeight:44}}>{fa?"بروزرسانی":"Refresh Timesheet"}</button>
    {error?<p role="alert">{fa?"اطلاعات تایم‌شیت در دسترس نیست؛ هیچ عدد تخمینی نمایش داده نمی‌شود.":"Timesheet unavailable; no estimated values are displayed."}</p>:!data?<p role="status">{fa?"در حال خواندن تایم‌شیت…":"Loading Timesheet…"}</p>:<>
      {!overview&&<div style={{display:"flex",gap:8,flexWrap:"wrap",margin:"12px 0"}}>
        <label style={{minWidth:0,flex:"1 1 130px"}}>{fa?"ماه":"Month"} <select value={month} onChange={e=>setMonth(e.target.value)} style={{width:"100%"}}><option value="">{fa?"همه":"All"}</option>{months.map(m=><option key={m}>{m}</option>)}</select></label>
        <label style={{minWidth:0,flex:"1 1 130px"}}>{fa?"شخص":"Person"} <select value={person} onChange={e=>setPerson(e.target.value)} style={{width:"100%"}}><option value="">{fa?"همه":"All"}</option>{data.people.map(p=><option key={p.userId} value={p.userId}>{p.fullName}</option>)}</select></label>
      </div>}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,125px),1fr))",gap:8,margin:"12px 0"}}>
        <div style={card}><div>{fa?"ساعت ثبت‌شده":"Logged hours"}</div><strong>{hours(total)}</strong></div>
        <div style={card}><div>{fa?"رکورد کاری":"Time entries"}</div><strong>{rows.length}</strong></div>
        <div style={card}><div>{fa?"افراد دارای رکورد":"People with entries"}</div><strong>{new Set(rows.map(e=>e.userId)).size}</strong></div>
      </div>
      <p role="note">{fa?"ساعات خام ممکن است شامل رکوردهای آزمایشی باشد و ساعات قابل پرداخت محسوب نمی‌شود. برای تأیید کارکرد و تعریف قرارداد، Payroll همان فرد و ماه را باز کنید.":"Raw logged time may include historical or test records; these are not payable hours. Open Payroll for the person and month to review time and configure compensation."}</p>
      {!overview&&<><h4>{fa?"ساعات به تفکیک فرد":"Hours by person"}</h4>{data.people.filter(p=>rows.some(e=>e.userId===p.userId)).map(p=><div key={p.userId} style={{...card,marginBottom:8}}><strong>{p.fullName}</strong><p>{hours(rows.filter(e=>e.userId===p.userId).reduce((n,e)=>n+e.minutes,0))} {fa?"ساعت":"hours"}</p></div>)}
        <h4>{fa?"رکوردهای کاری":"Time entries"}</h4>{rows.map(e=><div key={e.id} style={{...card,marginBottom:8}}><strong>{names.get(e.userId)}</strong><p>{e.workDate} · {hours(e.minutes)} {fa?"ساعت":"hours"}</p>{onPayroll&&<button type="button" onClick={()=>onPayroll(e.userId,e.workDate.slice(0,7))}>{fa?"حقوق همین فرد و ماه":"Open payroll for this person and month"}</button>}</div>)}
        {!rows.length&&<p>{fa?"رکوردی برای این فیلتر وجود ندارد.":"No entries for this filter."}</p>}
      </>}
    </>}
    <p><a href="/blog/login?next=timesheet">{fa?"باز کردن تایم‌شیت":"Open Timesheet"}</a></p>
  </section>;
}
