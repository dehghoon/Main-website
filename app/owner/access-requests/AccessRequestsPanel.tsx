"use client";
import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase-browser';
import styles from './requests.module.css';
export type CatalogPermission = { permission: string; area: string; label: string; description: string | null };
export type AccessRequest = { request_id: string; user_id: string; employee_email: string; status: 'pending'|'approved'|'rejected'; requested_at: string; reviewed_at: string|null; review_note: string|null; permissions: string[]; requested_permissions?: string[] };
type Review = (id: string, permissions: string[], note: string) => Promise<void>;
const statusLabels = {pending:'در انتظار',approved:'تأییدشده',rejected:'ردشده'};
export function RequestsView({requests,catalog,onReview,busy,message}: {requests: AccessRequest[];catalog:CatalogPermission[];onReview:Review;busy:string|null;message:string}) {
  const [tab,setTab]=useState<AccessRequest['status']>('pending');
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState<Record<string,string[]>>({});
  const [rejecting,setRejecting]=useState<string|null>(null);
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [localError,setLocalError]=useState('');
  const validRequested=(r:AccessRequest)=>(r.requested_permissions??[]).filter(p=>catalog.some(c=>c.permission===p));
  const values=(r:AccessRequest)=>selected[r.request_id]??validRequested(r);
  function toggle(r:AccessRequest,p:string) {const v=new Set(values(r));if(v.has(p))v.delete(p);else v.add(p);setSelected(s=>({...s,[r.request_id]:[...v]}));}
  async function submit(r:AccessRequest,permissions:string[],note='') {setLocalError('');try{await onReview(r.request_id,permissions,note);setRejecting(null);}catch(e){setLocalError(e instanceof Error?e.message:'ذخیره ناموفق بود.');}}
  function chips(r:AccessRequest,items:CatalogPermission[]) {return <div className={styles.chips}>{items.map(p=><div key={p.permission} className={styles.chipRow}><button type="button" disabled={busy!==null} aria-pressed={values(r).includes(p.permission)} onClick={()=>toggle(r,p.permission)}>{/all.*engineering|engineering.*all/i.test(p.permission+' '+p.label)?'دسترسی داخلی به همهٔ ابزارها':p.label}</button>{p.description&&<details className={styles.info}><summary aria-label={`توضیح ${p.label}`}>ⓘ</summary><p>{p.description}</p></details>}</div>)}</div>;}
  return <section className={styles.shell} dir="rtl" lang="fa" aria-label="تأیید دسترسی کارکنان">
    <header className={styles.heading}><div><span>مدیریت کارکنان</span><h2>درخواست‌های دسترسی</h2><p>هر درخواست را بررسی و فقط دسترسی لازم را تأیید کنید.</p></div><b className={styles.count}>{requests.filter(r=>r.status==='pending').length} در انتظار</b></header>
    <div className={styles.toolbar}><nav aria-label="وضعیت درخواست">{(['pending','approved','rejected'] as const).map(t=><button type="button" key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{statusLabels[t]} <b>{requests.filter(r=>r.status===t).length}</b></button>)}</nav><label>جستجوی ایمیل<input type="search" dir="ltr" value={search} onChange={e=>setSearch(e.target.value)} placeholder="name@example.com"/></label></div>
    {(message||localError)&&<p role="status" className={styles.notice}>{localError||message}</p>}
    <div className={styles.list}>{requests.filter(r=>r.status===tab&&r.employee_email.toLowerCase().includes(search.toLowerCase().trim())).map(r=>{const requested=validRequested(r);return <article key={r.request_id} className={styles.card}>
      <div className={styles.summary}><div><strong dir="ltr">{r.employee_email}</strong><p><time dateTime={r.requested_at}>{new Date(r.requested_at).toLocaleDateString('fa-IR')}</time> · {r.status==='pending'?(requested.length?`${requested.length} دسترسی درخواست‌شده`:'درخواست عضویت؛ دسترسی مشخص نشده'):statusLabels[r.status]}</p></div>{r.status==='pending'&&requested.length>0&&<button className={styles.primary} type="button" disabled={busy!==null} onClick={()=>void submit(r,requested)}>تأیید موارد درخواست‌شده</button>}</div>
      <details className={styles.detail}><summary>{r.status==='pending'?'بررسی و تنظیم دسترسی':'مشاهدهٔ جزئیات'}</summary>
        {r.status==='pending'?<>
          {requested.length>0?chips(r,catalog.filter(p=>requested.includes(p.permission))):<p>این درخواست فقط برای عضویت ثبت شده است. دسترسی‌ها را خودتان انتخاب کنید.</p>}
          <details className={styles.more} open={requested.length===0}><summary>افزودن دسترسی</summary>{[...new Set(catalog.map(p=>p.area))].map(area=><fieldset key={area}><legend>{area}</legend>{chips(r,catalog.filter(p=>p.area===area&&!requested.includes(p.permission)))}</fieldset>)}</details>
          <div className={styles.actions}><button className={styles.primary} type="button" disabled={busy!==null||values(r).length===0} onClick={()=>void submit(r,values(r))}>تأیید {values(r).length} دسترسی انتخاب‌شده</button><button className={styles.danger} type="button" disabled={busy!==null} onClick={()=>setRejecting(rejecting===r.request_id?null:r.request_id)}>رد درخواست</button></div>
          {rejecting===r.request_id&&<div className={styles.reject}><label>دلیل رد<textarea value={notes[r.request_id]??''} onChange={e=>setNotes(n=>({...n,[r.request_id]:e.target.value}))}/></label><button className={styles.danger} disabled={busy!==null} type="button" onClick={()=>void submit(r,[],notes[r.request_id]??'')}>ثبت رد درخواست</button></div>}
        </>:<><p>{r.permissions.map(p=>catalog.find(c=>c.permission===p)?.label??p).join('، ')||'دسترسی ثبت نشده است.'}</p>{r.review_note&&<p>{r.review_note}</p>}</>}
      </details>
    </article>})}</div>
    {!requests.some(r=>r.status===tab&&r.employee_email.toLowerCase().includes(search.toLowerCase().trim()))&&<p className={styles.empty}>درخواستی در این بخش پیدا نشد.</p>}
  </section>;
}
export default function AccessRequestsPanel() {
  const [requests,setRequests]=useState<AccessRequest[]>([]),[catalog,setCatalog]=useState<CatalogPermission[]>([]),[busy,setBusy]=useState<string|null>(null),[message,setMessage]=useState('');
  async function token(){const s=getSupabase();if(!s)throw Error('اتصال حساب در دسترس نیست.');const {data,error}=await s.auth.getSession();if(error||!data.session)throw Error('با حساب مالک وارد شوید.');return data.session.access_token;}
  const load=useCallback(async()=>{const r=await fetch('/api/access-requests',{headers:{Authorization:`Bearer ${await token()}`},cache:'no-store'});const b=await r.json();if(!r.ok)throw Error(b.error??'خواندن درخواست‌ها ناموفق بود.');setRequests(b.requests??[]);setCatalog(b.catalog??[]);},[]);
  useEffect(()=>{void load().catch(e=>setMessage(e.message));},[load]);
  async function review(id:string,permissions:string[],note:string){setBusy(id);setMessage('');try{const r=await fetch('/api/access-requests',{method:'POST',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:id,permissions,note})});const b=await r.json();if(!r.ok)throw Error(b.error??'ذخیره ناموفق بود.');await load();setMessage(permissions.length?'دسترسی‌ها تأیید شدند.':'درخواست رد شد.');}finally{setBusy(null);}}
  return <RequestsView requests={requests} catalog={catalog} onReview={review} busy={busy} message={message}/>;
}
