"use client";
import { useState } from "react";
type Check = {name:string;status:"pass"|"warning"|"fail"|"unknown";detail:string};
type Report = {environment:string;checkedAt:string;checks:Check[];drawings:Check[]};
const labels = {pass:"Passed",warning:"Needs review",fail:"Failed",unknown:"Not verified"};
const colors = {pass:"#166534",warning:"#92400e",fail:"#991b1b",unknown:"#475569"};
export default function Gpt7IntegrationHealth({token}:{token:string}) {
 const [report,setReport]=useState<Report|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [history,setHistory]=useState<Report[]>([]);
 async function run(){
  setBusy(true);setError("");
  try {
   const r=await fetch("/api/admin/access-manager/gpt7-diagnostics",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const data=await r.json();
   if(!r.ok) throw new Error(data.error||"Diagnostics unavailable");
   setReport(data);setHistory(h=>[data,...h].slice(0,5));
  } catch(e){setError(e instanceof Error?e.message:"Diagnostics unavailable");}
  finally{setBusy(false);}
 }
 function items(checks:Check[]){return <ul style={{listStyle:"none",padding:0,display:"grid",gap:8}}>{checks.map((c,i)=><li key={i} style={{border:"1px solid #cbd5e1",borderRadius:8,padding:10}}><div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"space-between"}}><strong>{c.name}</strong><span style={{color:colors[c.status],background:"#f8fafc",padding:"2px 6px",borderRadius:4}}>{labels[c.status]}</span></div><p style={{margin:"6px 0 0"}}>{c.detail}</p></li>)}</ul>}
 return <section lang="en" dir="ltr" aria-label="GPT-7 Integration Health" style={{border:"1px solid #cbd5e1",borderRadius:12,padding:16,marginBlock:16}}>
  <h3>GPT-7 Integration Health</h3><p>Structural Labeling → GPT-7 → YOLO. Read-only checks; no export, dataset change or training.</p>
  <button type="button" disabled={busy} onClick={()=>void run()}>{busy?"Checking…":"Run full diagnostics"}</button>
  {error&&<p role="alert">{error}</p>}
  {report&&<><p role="status">Last checked: {new Date(report.checkedAt).toLocaleString()} · {report.environment}</p>{items(report.checks)}{report.drawings.length>0&&<details><summary>Drawing verification ({report.drawings.length})</summary>{items(report.drawings)}</details>}<details><summary>Recent checks in this session ({history.length})</summary>{history.map(h=><details key={h.checkedAt}><summary>{new Date(h.checkedAt).toLocaleString()} · {h.environment}</summary>{items(h.checks)}{items(h.drawings)}</details>)}</details></>}
 </section>
}
