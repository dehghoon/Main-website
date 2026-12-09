"use client";
import {useEffect,useRef,useState} from "react";
import AccountingWaveWriteTest from "./AccountingWaveWriteTest";
type RecordRow={id:string;name:string;status?:string};
type LocalAccount={id:string;code:string;name:string};
type Mapping={account_id:string;wave_account_id:string};
const kinds=["accounts","customers","products","invoices","capabilities"] as const;
type Kind=typeof kinds[number];
const endpoint="/api/admin/access-manager/accounting/wave-integration";
export default function AccountingWaveIntegration({token,language}:{token:string;language:"en"|"fa"}){
 const fa=language==="fa";
 const [business,setBusiness]=useState<RecordRow|null>(null),[kind,setKind]=useState<Kind>("accounts"),[rows,setRows]=useState<RecordRow[]>([]),[page,setPage]=useState(1),[more,setMore]=useState(false),[readVerified,setReadVerified]=useState(false);
 const [local,setLocal]=useState<LocalAccount[]>([]),[mappings,setMappings]=useState<Mapping[]>([]),[localId,setLocalId]=useState(""),[waveId,setWaveId]=useState(""),[reviewed,setReviewed]=useState(false);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(""),[mutations,setMutations]=useState<string[]|null>(null);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>{setBusiness(null);setRows([]);setLocal([]);setMappings([]);setStatus("");setReadVerified(false);setBusy(false);setLocalId("");setWaveId("");setReviewed(false);setMutations(null);return()=>{active.current?.abort();active.current=null}},[token]);
 async function get(action:string,signal:AbortSignal,p=1){
  const r=await fetch(endpoint+"?"+new URLSearchParams({action,page:String(p)}),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});const b=await r.json();if(!r.ok)throw Error(typeof b.error==="string"?b.error:"unavailable");return b;
 }
 async function load(nextKind:Kind=kind,nextPage=1){
  if(!token||active.current)return;
  const c=new AbortController();active.current=c;setBusy(true);setKind(nextKind);setPage(nextPage);setStatus("");setRows([]);setMore(false);setReadVerified(false);setWaveId("");setLocalId("");setReviewed(false);setMutations(null);setBusiness(null);setLocal([]);setMappings([]);
  try{
   const b=await get(nextKind,c.signal,nextPage);
   if(c.signal.aborted)return;
   setBusiness(b.business);setReadVerified(true);
   if(nextKind==="capabilities"){setMutations(b.availableMutationNames);return}
   setRows(b.records);setMore(b.mayHaveMore);
   if(nextKind==="accounts"){
    const m=await get("mapping",c.signal);if(c.signal.aborted)return;if(m.business.id!==b.business.id)throw Error("business_changed");
    setLocal(m.localAccounts);setMappings(m.mappings);
   }
  }catch(e){if(!c.signal.aborted)setStatus((fa?"خواندن تأیید نشد: ":"Read not verified: ")+(e instanceof Error?e.message:"unavailable"))}
  finally{if(active.current===c){active.current=null;setBusy(false)}}
 }
 async function save(){
  if(!business||!localId||!waveId||!reviewed||!readVerified||active.current)return;
  const c=new AbortController();active.current=c;setBusy(true);setStatus("");
  try{
   const r=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"save_mapping",businessId:business.id,localAccountId:localId,waveAccountId:waveId,page,reviewed}),signal:c.signal});const b=await r.json();if(!r.ok||b.status!=="mapping_saved")throw Error(b.error??"mapping_failed");
   const m=await get("mapping",c.signal);if(c.signal.aborted)return;if(m.business.id!==business.id)throw Error("business_changed");setMappings(m.mappings);setLocalId("");setWaveId("");setReviewed(false);setStatus(fa?"نگاشت در Linkoteq ذخیره شد.":"Mapping saved in Linkoteq.");
  }catch(e){if(!c.signal.aborted)setStatus((fa?"ذخیره تأیید نشد: ":"Save not confirmed: ")+(e instanceof Error?e.message:"unavailable"))}finally{if(active.current===c){active.current=null;setBusy(false)}}
 }
 return <section><h3>{fa?"اتصال Wave — Linkoteq":"Wave integration — Linkoteq"}</h3><p>{fa?"شرکت موجود Linkoteq با نام دقیق شناسایی می‌شود. هیچ شرکت دیگری انتخاب نمی‌شود.":"The existing Linkoteq business is resolved by its exact name. No other business is selected."}</p>
 <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{kinds.map(k=><button key={k} type="button" aria-pressed={k===kind} disabled={busy} onClick={()=>void load(k)}>{({accounts:"Read accounts",customers:"Read customers",products:"Read products",invoices:"Read invoices",capabilities:"Check API capabilities"})[k]}</button>)}</div>
 {busy&&<p role="status">Loading…</p>}{status&&<p role="status">{status}</p>}
 {business&&<p>{fa?"شرکت":"Business"}: <strong>{business.name}</strong></p>}
 {readVerified&&kind!=="capabilities"&&<><p>{rows.length} records · Page {page} · Read verified</p><div style={{maxHeight:360,overflowY:"auto"}}>{rows.map(r=><p key={r.id}>{r.name}{r.status?" · "+r.status:""}</p>)}</div><button type="button" disabled={busy||page<=1} onClick={()=>void load(kind,page-1)}>Previous</button> <button type="button" disabled={busy||!more||page>=100} onClick={()=>void load(kind,page+1)}>Next</button></>}
 {readVerified&&kind==="accounts"&&local.length>0&&<section><h4>{fa?"نگاشت حساب‌ها":"Account mapping"}</h4><p>{mappings.length} mappings saved. Match only accounts representing the same accounting purpose. Existing mappings cannot be overwritten.</p><label>Linkoteq account<select value={localId} disabled={busy} onChange={e=>{setLocalId(e.target.value);setReviewed(false)}}><option value="">Select local account</option>{local.filter(a=>!mappings.some(m=>m.account_id===a.id)).map(a=><option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}</select></label><label>Wave account<select value={waveId} disabled={busy} onChange={e=>{setWaveId(e.target.value);setReviewed(false)}}><option value="">Select Wave account</option>{rows.filter(a=>!mappings.some(m=>m.wave_account_id===a.id)).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed the account match.</label><button type="button" disabled={busy||!localId||!waveId||!reviewed} onClick={()=>void save()}>Save account mapping</button></section>}
 {mutations&&<><h4>API schema capabilities</h4>{mutations.length?mutations.map(n=><p key={n}>{n}</p>):<p>No supported names returned.</p>}<p>Schema availability does not establish permission to create a record or plan eligibility.</p></>}
 <AccountingWaveWriteTest token={token} language={language}/><p>{fa?"انتقال نهایی سند و پرداخت هنوز فعال نیست.":"General ledger posting and payment remain disabled."}</p></section>;
}
