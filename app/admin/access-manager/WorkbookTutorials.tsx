'use client';
import {useEffect,useState} from 'react';
import styles from './seo.module.css';
type Draft={id:string;week_start:string;workbook_id:string;title:string;package_text:string;status:string};
export default function WorkbookTutorials({token,preview}:{token:string;preview:boolean}){
 const [rows,setRows]=useState<Draft[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [week,setWeek]=useState(''),[workbook,setWorkbook]=useState(''),[title,setTitle]=useState(''),[body,setBody]=useState('');
 async function load(){try{const r=await fetch('/api/admin/access-manager/tutorials',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok)throw Error('Tutorial storage unavailable');setRows((await r.json()).drafts);}catch(e){setError(String(e));}}
 useEffect(()=>{if(!preview)void load();},[token,preview]);
 async function save(){setBusy(true);setError('');try{const r=await fetch('/api/admin/access-manager/tutorials',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({week_start:week,workbook_id:workbook,title,package_text:body})});if(!r.ok)throw Error((await r.json()).error||'Save failed');await load();setBody('');}catch(e){setError(String(e));}finally{setBusy(false);}}
 async function approve(id:string){setBusy(true);setError('');try{const r=await fetch('/api/admin/access-manager/tutorials',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'approve',id})});if(!r.ok)throw Error('Approval failed');await load();}catch(e){setError(String(e));}finally{setBusy(false);}}
 return <section className={styles.root}><h3>Weekly Engineering Tutorials</h3><p>GPT8 · Thursday 09:00 Toronto · English · 2–3 minutes</p><p>LinkedIn / Facebook / Instagram: owner-approved manual workflow. YouTube / Reddit: connection pending. No automatic publication.</p>
 <label>Week starting (Monday)<input type="date" value={week} onChange={e=>setWeek(e.target.value)}/></label>
 <label>Workbook ID<input value={workbook} onChange={e=>setWorkbook(e.target.value)}/></label>
 <label>Title<input value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label>Script, storyboard, SEO and five captions<textarea rows={8} value={body} onChange={e=>setBody(e.target.value)}/></label>
 <button disabled={preview||busy||!week||!workbook||!title||!body} onClick={()=>void save()}>Save private draft</button>
 {error&&<p role="alert">{error}</p>}
 {rows.map(d=><details key={d.id}><summary>{d.week_start} · {d.title} · {d.status}</summary><a href={'/learning/workbooks/'+d.workbook_id}>Workbook page</a><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{d.package_text}</pre>{d.status==='draft'&&<button disabled={busy||preview} onClick={()=>void approve(d.id)}>Approve script (does not publish)</button>}</details>)}
 </section>;
}
