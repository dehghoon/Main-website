"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, Download, LayoutGrid, ListFilter, Search, ShieldCheck } from "lucide-react";
import styles from "./crm.module.css";

export const CRM_STAGES = ["New", "Researched", "Contacted", "Replied", "Discovery", "Trial started", "Trial day 15 check-in", "Converted", "Not now", "Lost"] as const;
type Stage = typeof CRM_STAGES[number];
type Organization = { id:string; name:string; type:string; city:string|null; province:string|null; website:string|null; linkedin_url:string|null; notes:string|null; why_it_fits:string|null; verification_status:string; owner_verified:boolean; stage:Stage; public_email:string|null; public_phone:string|null; consent_status:"missing"|"express"|"implied"|"suppressed"; next_step:string|null; next_step_at:string|null; source_urls:string[]; updated_at:string };
type Summary = { total:number; verified:number; consentReady:number; dueToday:number; byStage:Record<string,number> };

function csvCell(value: unknown) { const text = value == null ? "" : String(value); return `"${text.replaceAll('"','""')}"`; }
function downloadCsv(rows: Organization[]) {
  const keys:(keyof Organization)[]=["name","type","city","province","website","public_email","public_phone","stage","verification_status","owner_verified","consent_status","next_step","next_step_at"];
  const csv=[keys.join(","),...rows.map(row=>keys.map(key=>csvCell(row[key])).join(","))].join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=`linkoteq-crm-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url);
}

export default function CrmWorkspace({token,preview=false}:{token:string;preview?:boolean}) {
  const [rows,setRows]=useState<Organization[]>([]),[summary,setSummary]=useState<Summary|null>(null),[status,setStatus]=useState<"loading"|"ready"|"error">(preview?"ready":"loading");
  const [query,setQuery]=useState(""),[province,setProvince]=useState(""),[stage,setStage]=useState(""),[mode,setMode]=useState<"table"|"board"|"today">("table"),[selected,setSelected]=useState<Organization|null>(null),[busy,setBusy]=useState("");
  const load=useCallback(async()=>{if(preview)return;setStatus("loading");try{const r=await fetch("/api/admin/access-manager/crm",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});const b=await r.json();if(!r.ok)throw Error(b.error);setRows(b.organizations??[]);setSummary(b.summary??null);setStatus("ready");}catch{setStatus("error");}},[token,preview]);
  useEffect(()=>{void load();},[load]);
  const provinces=useMemo(()=>[...new Set(rows.map(row=>row.province).filter(Boolean))].sort() as string[],[rows]);
  const filtered=useMemo(()=>rows.filter(row=>(!province||row.province===province)&&(!stage||row.stage===stage)&&(!query||[row.name,row.city,row.province,row.public_email,row.why_it_fits].some(v=>v?.toLowerCase().includes(query.toLowerCase())))),[rows,province,stage,query]);
  async function changeStage(row:Organization,next:Stage){setBusy(row.id);try{const r=await fetch("/api/admin/access-manager/crm",{method:"PATCH",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({id:row.id,stage:next})});const b=await r.json();if(!r.ok)throw Error(b.error);setRows(current=>current.map(item=>item.id===row.id?{...item,stage:next}:item));setSelected(current=>current?.id===row.id?{...current,stage:next}:current);}finally{setBusy("");}}
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/Toronto"});
  const todayRows=filtered.filter(row=>Boolean(row.next_step_at&&row.next_step_at.slice(0,10)<=today));
  return <section className={styles.root} aria-label="Leads and CRM">
    <header className={styles.heading}><div><span className={styles.eyebrow}>LEADS & CRM</span><h3>Prospect pipeline</h3><p>Private owner workspace · Toronto time · outbound messages always require approval</p></div><div className={styles.actions}><button type="button" onClick={()=>downloadCsv(filtered)} disabled={!filtered.length}><Download size={17}/>Export CSV</button><button type="button" onClick={()=>void load()} disabled={status==="loading"||preview}>Refresh</button></div></header>
    <div className={styles.kpis}>{[
      ["Prospects",summary?.total??rows.length],["Owner verified",summary?.verified??0],["CASL ready",summary?.consentReady??0],["Due today",summary?.dueToday??todayRows.length]
    ].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <div className={styles.notice}><ShieldCheck size={20}/><p><strong>CASL guardrail:</strong> a public email address is not consent. Verify consent and suppression status before any commercial email. GPT may draft, but never sends.</p></div>
    <div className={styles.toolbar}>
      <label className={styles.search}><Search size={18}/><span className="srOnly">Search CRM</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search firm, city, email…"/></label>
      <label><span>Province</span><select value={province} onChange={e=>setProvince(e.target.value)}><option value="">All</option>{provinces.map(v=><option key={v}>{v}</option>)}</select></label>
      <label><span>Stage</span><select value={stage} onChange={e=>setStage(e.target.value)}><option value="">All</option>{CRM_STAGES.map(v=><option key={v}>{v}</option>)}</select></label>
      <div className={styles.viewSwitch} role="group" aria-label="CRM view"><button aria-pressed={mode==="table"} onClick={()=>setMode("table")}><ListFilter size={17}/>Table</button><button aria-pressed={mode==="board"} onClick={()=>setMode("board")}><LayoutGrid size={17}/>Board</button><button aria-pressed={mode==="today"} onClick={()=>setMode("today")}><CalendarCheck size={17}/>Today</button></div>
    </div>
    {preview&&<p className={styles.empty}>CRM data loads only in the authenticated owner workspace.</p>}
    {status==="loading"&&<div className={styles.skeleton} role="status">Loading private CRM…</div>}
    {status==="error"&&<p role="alert" className={styles.empty}>CRM is unavailable. The private database migration or server connection may still need to be completed.</p>}
    {status==="ready"&&mode==="table"&&<div className={styles.tableWrap}><table><thead><tr><th>Organization</th><th>Location</th><th>Stage</th><th>Contact</th><th>Consent</th><th>Verification</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id} onClick={()=>setSelected(row)}><th><button className={styles.textButton}>{row.name}</button><small>{row.type}</small></th><td>{[row.city,row.province].filter(Boolean).join(", ")||"—"}</td><td><span className={styles.stage}>{row.stage}</span></td><td>{row.public_email||row.public_phone||"—"}</td><td data-state={row.consent_status}>{row.consent_status}</td><td>{row.owner_verified?"Owner verified":row.verification_status}</td></tr>)}</tbody></table></div>}
    {status==="ready"&&mode==="board"&&<div className={styles.board}>{CRM_STAGES.map(column=><section key={column}><header><strong>{column}</strong><span>{filtered.filter(row=>row.stage===column).length}</span></header>{filtered.filter(row=>row.stage===column).map(row=><button key={row.id} className={styles.card} onClick={()=>setSelected(row)}><strong>{row.name}</strong><span>{row.city||"Unknown city"} · {row.province||"—"}</span><small>{row.consent_status==="missing"?"Consent missing":row.consent_status}</small></button>)}</section>)}</div>}
    {status==="ready"&&mode==="today"&&<div className={styles.today}><h4>Today · Toronto</h4>{todayRows.length?todayRows.map(row=><button key={row.id} className={styles.card} onClick={()=>setSelected(row)}><strong>{row.name}</strong><span>{row.next_step||"Follow up"}</span><small>{row.next_step_at?.slice(0,10)}</small></button>):<p className={styles.empty}>No overdue or due tasks in the current view.</p>}</div>}
    {status==="ready"&&!filtered.length&&<p className={styles.empty}>No prospects match these filters.</p>}
    {selected&&<div className={styles.backdrop} role="presentation" onClick={()=>setSelected(null)}><aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="crm-detail-title" onClick={e=>e.stopPropagation()}><button className={styles.close} onClick={()=>setSelected(null)} aria-label="Close">×</button><h3 id="crm-detail-title">{selected.name}</h3><p>{[selected.city,selected.province].filter(Boolean).join(", ")} · {selected.type}</p><dl><div><dt>Public contact</dt><dd>{selected.public_email||"—"}<br/>{selected.public_phone||""}</dd></div><div><dt>Consent</dt><dd>{selected.consent_status}</dd></div><div><dt>Verification</dt><dd>{selected.owner_verified?"Owner verified":selected.verification_status}</dd></div></dl>{selected.why_it_fits&&<><h4>Why it fits</h4><p>{selected.why_it_fits}</p></>}<label>Pipeline stage<select value={selected.stage} disabled={busy===selected.id} onChange={e=>void changeStage(selected,e.target.value as Stage)}>{CRM_STAGES.map(v=><option key={v}>{v}</option>)}</select></label><div className={styles.drawerLinks}>{selected.website&&<a href={selected.website} target="_blank" rel="noreferrer">Website</a>}{selected.linkedin_url&&<a href={selected.linkedin_url} target="_blank" rel="noreferrer">LinkedIn</a>}{selected.source_urls.map(url=><a key={url} href={url} target="_blank" rel="noreferrer">Public source</a>)}</div></aside></div>}
  </section>;
}
