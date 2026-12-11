'use client';
import {useEffect,useState} from 'react';
import styles from './seo.module.css';

export type ReviewRow={website_path:string;primary_query:string|null;review_status:string;assigned_to:string;reviewer_notes:string;reviewed_at:string|null};
export type SocialRow={id:string;website_path:string;platform:string;source_kind:string;source_ref:string|null;social_url:string|null;verification_status:string;website_to_social:string;social_to_website:string;verified_at:string|null};
export type TaskRow={id:string;website_path:string;title:string;details:string;assigned_to:string;priority:string;source:string;status:string};
export type Candidate={sourceKind:string;sourceRef:string;websitePath:string;anchor?:string;title:string;platform:string;status:string;permalink:string|null;publishedAt:string|null;hasExternalId:boolean};
export type WorkflowSnapshot={
 pageReviews:ReviewRow[];socialLinks:SocialRow[];actionItems:TaskRow[];
 articles:{slug:string;title:string}[];newsItems:{slug:string;title:string}[];
 socialCandidates:Candidate[];workflowAvailable:boolean;
 sourceAvailability:{articles:boolean;news:boolean;blogSocial:boolean;newsSocial:boolean};
};
type Inventory={path:string;title:string;group:string}[];
const reviewStatuses=[['pending','بررسی‌نشده'],['in_review','در حال بررسی'],['needs_changes','نیازمند اصلاح'],['approved','تأییدشده'],['not_applicable','نامرتبط']];
const linkStatuses=[['pending','نامشخص'],['verified','تأییدشده'],['missing','لینک موجود نیست'],['not_applicable','نامرتبط']];
const taskStatuses=[['open','باز'],['in_progress','در حال انجام'],['in_review','در انتظار بررسی'],['done','تکمیل'],['blocked','مسدود']];
export default function SeoOperations({token,preview,data,inventory,onSaved}:{token:string;preview:boolean;data:WorkflowSnapshot;inventory:Inventory;onSaved:()=>Promise<void>}) {
 const [page,setPage]=useState('/'),[intent,setIntent]=useState(''),[notes,setNotes]=useState(''),[assigned,setAssigned]=useState('GPT8'),[review,setReview]=useState('pending');
 const [title,setTitle]=useState(''),[details,setDetails]=useState(''),[taskOwner,setTaskOwner]=useState('GPT8'),[priority,setPriority]=useState('medium');
 const [platform,setPlatform]=useState('linkedin'),[manualUrl,setManualUrl]=useState('');
 const [edits,setEdits]=useState<Record<string,{socialUrl:string;verificationStatus:string;websiteToSocial:string;socialToWebsite:string}>>({});
 const [candidateStatus,setCandidateStatus]=useState('published');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{
  const r=data.pageReviews.find(r=>r.website_path===page);
  setIntent(r?.primary_query||'');setNotes(r?.reviewer_notes||'');setAssigned(r?.assigned_to||'GPT8');setReview(r?.review_status||'pending');
 },[page,data.pageReviews]);
 const disabled=busy||preview||!data.workflowAvailable;
 async function send(action:string,payload:Record<string,unknown>){
  if(disabled)return false;
  setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/admin/access-manager/seo',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...payload})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'request_failed');
   await onSaved();setMessage('تغییر در بخش خصوصی SEO ثبت شد.');return true;
  }catch(e){setMessage('ثبت انجام نشد: '+(e instanceof Error?e.message:'request_failed'));return false;}
  finally{setBusy(false);}
 }
 const audited=data.pageReviews.length,approved=data.pageReviews.filter(x=>x.review_status==='approved').length;
 const tracked=data.socialLinks.length,verified=data.socialLinks.filter(x=>x.verification_status==='verified').length;
 const published=data.socialCandidates.filter(x=>x.status==='published');
 const withUrl=published.filter(x=>x.permalink);
 return <div>
  <section className={styles.box} aria-label="ممیزی اختصاصی SEO">
   <h4>ممیزی محتوایی GPT8 و کنترل فنی GPT4</h4>
   <p>{audited} صفحه دارای سابقهٔ بازبینی؛ {approved} تأییدشده. عنوان‌های پیشنهادی و داده‌های قالب مشترک به‌تنهایی به معنی تأیید SEO نیستند.</p>
   {!data.workflowAvailable&&<p role="alert">جدول‌های خصوصی گردش‌کار در سرور هنوز آماده نیستند؛ ویرایش غیرفعال است.</p>}
   <div className={styles.actions}>
    <label>صفحه <select value={page} onChange={e=>setPage(e.target.value)}>{inventory.map(x=><option key={x.path} value={x.path}>{x.title}</option>)}</select></label>
    <label>مسئول <select value={assigned} onChange={e=>setAssigned(e.target.value)}><option value="GPT8">GPT8 · محتوا</option><option value="GPT4">GPT4 · اجرا</option></select></label>
    <label>وضعیت <select value={review} onChange={e=>setReview(e.target.value)}>{reviewStatuses.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   </div>
   <label>عبارت جست‌وجوی اصلی <input value={intent} maxLength={180} onChange={e=>setIntent(e.target.value)} placeholder="مثال: Reinforced Concrete Beam Design Excel"/></label>
   <label>شواهد و اصلاحات <textarea value={notes} maxLength={3000} rows={3} onChange={e=>setNotes(e.target.value)} placeholder="منبع، محدودیت‌ها و تصمیم تحریریه"/></label>
   <div className={styles.actions}><button type="button" disabled={disabled} onClick={()=>void send('save-page-review',{websitePath:page,primaryQuery:intent,reviewerNotes:notes,assignedTo:assigned,reviewStatus:review})}>ذخیره ممیزی صفحه</button></div>
  </section>
  <section className={styles.box} aria-label="وظایف SEO">
   <h4>وظایف GPT8 و GPT4</h4>
   <p>ثبت پیگیری محتوا، متاتگ، تصویر، لینک‌سازی یا مشکلات فنی بدون تغییر خودکار صفحات عمومی.</p>
   <label>عنوان کار <input maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="مثال: اصلاح عنوان اکسل طراحی تیر"/></label>
   <label>جزئیات و شواهد <textarea maxLength={3000} value={details} onChange={e=>setDetails(e.target.value)} rows={2}/></label>
   <div className={styles.actions}>
    <label>مسئول <select value={taskOwner} onChange={e=>setTaskOwner(e.target.value)}><option value="GPT8">GPT8</option><option value="GPT4">GPT4</option></select></label>
    <label>اولویت <select value={priority} onChange={e=>setPriority(e.target.value)}><option value="low">پایین</option><option value="medium">متوسط</option><option value="high">بالا</option></select></label>
    <button type="button" disabled={disabled||title.trim().length<3} onClick={()=>void send('create-seo-task',{websitePath:page,title,details,assignedTo:taskOwner,priority,source:'manual'}).then(ok=>{if(ok){setTitle('');setDetails('');}})}>ایجاد وظیفه</button>
   </div>
   <div className={styles.scroll}><table><thead><tr><th>صفحه / کار</th><th>مسئول</th><th>اولویت</th><th>وضعیت</th></tr></thead><tbody>{data.actionItems.map(x=><tr key={x.id}><td><strong>{x.title}</strong><p dir="ltr">{x.website_path}</p>{x.details&&<details><summary>جزئیات</summary><p>{x.details}</p></details>}</td><td>{x.assigned_to}</td><td>{x.priority}</td><td><select disabled={disabled} value={x.status} onChange={e=>void send('update-seo-task',{id:x.id,status:e.target.value})}>{taskStatuses.map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></td></tr>)}</tbody></table>{!data.actionItems.length&&<p>هنوز وظیفه‌ای ثبت نشده است.</p>}</div>
  </section>
  <section className={styles.box} aria-label="ارتباط محتوای اجتماعی و سایت">
   <h4>Social Link Tracker</h4>
   <p>براساس اطلاعات ثبت‌شده در Supabase: {published.length} انتشار موفق؛ {withUrl.length} مورد دارای لینک عمومی ثبت‌شده. وجود URL به‌تنهایی به معنی تأیید دستی محتوای مقصد نیست.</p>
   <p>پیگیری‌های ذخیره‌شده: {tracked} · لینک‌های بازبینی و تأییدشده: {verified}. این بخش بدون تغییر موتورهای انتشار LinkedIn، Facebook، Instagram، YouTube و Reddit عمل می‌کند.</p>
   <label>فیلتر انتشار <select value={candidateStatus} onChange={e=>setCandidateStatus(e.target.value)}><option value="published">منتشرشده</option><option value="uncertain">نامشخص</option><option value="failed">ناموفق</option><option value="pending">در انتظار</option></select></label>
   <div className={styles.scroll}><table><thead><tr><th>محتوا / صفحهٔ مربوط</th><th>شبکه</th><th>لینک خارجی</th><th>پیگیری</th></tr></thead><tbody>{data.socialCandidates.filter(x=>x.status===candidateStatus).map((x,i)=>{
    const tracked=data.socialLinks.some(l=>l.website_path===x.websitePath&&l.platform===x.platform&&l.source_kind===x.sourceKind&&l.source_ref===x.sourceRef);
    return <tr key={x.sourceKind+x.sourceRef+x.platform+i}><td>{x.title}<p dir="ltr">{x.websitePath}{x.anchor?'#'+x.anchor:''}</p></td><td>{x.platform}</td><td>{x.permalink?<a href={x.permalink} target="_blank" rel="noreferrer">لینک ثبت‌شده</a>:x.hasExternalId?'شناسه موجود؛ permalink ناموجود':'ثبت نشده'}</td><td><button type="button" disabled={disabled||tracked} onClick={()=>void send('create-social-link',{websitePath:x.websitePath,platform:x.platform,sourceKind:x.sourceKind,sourceRef:x.sourceRef,socialUrl:x.permalink||''})}>{tracked?'در پیگیری':'افزودن به پیگیری'}</button></td></tr>;
   })}</tbody></table></div>
   <h4>ثبت لینک دستی معتبر</h4>
   <div className={styles.actions}><label>شبکه <select value={platform} onChange={e=>setPlatform(e.target.value)}>{['linkedin','facebook','instagram','youtube','reddit','x'].map(p=><option key={p} value={p}>{p}</option>)}</select></label><label>Permalink <input value={manualUrl} onChange={e=>setManualUrl(e.target.value)} type="url" placeholder="https://..."/></label><button type="button" disabled={disabled||!manualUrl} onClick={()=>void send('create-social-link',{websitePath:page,platform,sourceKind:'manual',sourceRef:'',socialUrl:manualUrl}).then(ok=>{if(ok)setManualUrl('');})}>ثبت برای بازبینی</button></div>
   <h4>تأیید لینک‌های دوطرفه</h4>
   <div className={styles.scroll}><table><thead><tr><th>صفحه و شبکه</th><th>Permalink</th><th>بررسی URL</th><th>لینک سایت به شبکه</th><th>لینک شبکه به سایت</th><th>ثبت</th></tr></thead><tbody>{data.socialLinks.map(x=>{
    const v=edits[x.id]||{socialUrl:x.social_url||'',verificationStatus:x.verification_status,websiteToSocial:x.website_to_social,socialToWebsite:x.social_to_website};
    const change=(key:keyof typeof v,value:string)=>setEdits(old=>({...old,[x.id]:{...v,[key]:value}}));
    return <tr key={x.id}><td><span dir="ltr">{x.website_path}</span><p>{x.platform} / {x.source_kind}</p></td><td><input type="url" value={v.socialUrl} onChange={e=>change('socialUrl',e.target.value)}/>{x.social_url&&<a href={x.social_url} target="_blank" rel="noreferrer">بازکردن</a>}</td><td><select value={v.verificationStatus} onChange={e=>change('verificationStatus',e.target.value)}><option value="needs_review">نیازمند بررسی</option><option value="verified">تأیید دستی</option><option value="rejected">رد</option></select></td><td><select value={v.websiteToSocial} onChange={e=>change('websiteToSocial',e.target.value)}>{linkStatuses.map(([k,l])=><option value={k} key={k}>{l}</option>)}</select></td><td><select value={v.socialToWebsite} onChange={e=>change('socialToWebsite',e.target.value)}>{linkStatuses.map(([k,l])=><option value={k} key={k}>{l}</option>)}</select></td><td><button type="button" disabled={disabled} onClick={()=>void send('update-social-link',{id:x.id,...v})}>ذخیره</button></td></tr>;
   })}</tbody></table>{!data.socialLinks.length&&<p>هیچ لینک اجتماعی برای تأیید ثبت نشده است.</p>}</div>
  </section>
  {message&&<p role="status" className={styles.message}>{message}</p>}
 </div>;
}
