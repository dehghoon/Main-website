'use client';
import {useEffect,useState} from 'react';
import {newsImagesFromZip} from '@/lib/news/zip';
import {captionParts,captionLimit} from '@/lib/news/policy';
import {newsDestinations} from '@/lib/news/batch';
import type {BatchResult} from '@/lib/news/batch';
import type {Platform,MediaKind} from '@/lib/news/policy';
type Media={id:string;kind:MediaKind;slot:number;status:string;public_url:string;github_path:string|null;filename:string};
type Dispatch={platform:Platform;kind:MediaKind;description:string;hashtags:string;status:string;external_post_id:string|null;external_post_url:string|null;error_message:string|null;provider_state?:{phase?:string}};
type Brief={website?:{title?:string;summary?:string;image_alt?:string};slides?:{headline?:string;detail?:string;visual?:string}[];captions?:Partial<Record<Platform,string>>;claim_limitations?:string};
export type WorkspaceReport={id:string;title:string;subtitle?:string|null;source_url:string;creative_brief:unknown;image_url?:string|null;carousel_urls?:string[];media?:Media[];dispatches?:Dispatch[];publications:{platform:string;status:string;external_post_url:string|null;caption?:string|null}[]};
function briefValue(value:unknown):Brief{return value&&typeof value==='object'&&!Array.isArray(value)?value as Brief:{};}
function safeUrl(value:unknown){try{const u=new URL(String(value));return u.protocol==='https:'&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}}
function defaultCopy(report:WorkspaceReport,platform:Platform,kind:MediaKind){
 const brief=briefValue(report.creative_brief),raw=(brief.captions?.[platform]||brief.website?.summary||report.subtitle||report.title).replace(/\\n/g,'\n');
 const tags=[...new Set(raw.match(/#[\p{L}\p{N}_]+/gu)??['#Linkoteq','#EngineeringTechnology'])].join(' ');
 let description=raw.replace(/#[\p{L}\p{N}_]+/gu,'').trim();
 if(kind==='video')description=`${report.title}\n\n${description.replace(/swipe[^.!?]*[.!?]?/gi,'').trim()}\n\nWatch the video and share your perspective.`;
 if(!description.includes(report.source_url))description+=`\n\nSource: ${report.source_url}`;
 return {description,hashtags:tags};
}
const errors:Record<string,string>={invalid_news_zip:'فایل ZIP معتبر نیست یا از ۶۰ مگابایت بیشتر است.',zip_requires_six_jpegs:'فایل ZIP باید دقیقاً پنج اسلاید JPEG و یک کلاژ JPEG داشته باشد؛ فایل‌های اضافی را حذف کنید.',zip_invalid_jpeg:'حداقل یکی از فایل‌های داخل ZIP تصویر JPEG معتبر نیست.',zip_image_dimensions_invalid:'پنج تصویر باید ۱۲۰۰×۱۲۰۰ و کلاژ باید ۱۶۰۰×۱۲۰۰ پیکسل باشد.',publish_already_claimed:'این ارسال قبلاً آغاز شده است؛ وضعیت را تازه‌سازی کنید.',existing_publication_requires_reconciliation:'برای این خبر قبلاً ارسال ثبت شده؛ ابتدا نتیجهٔ قبلی را بررسی کنید.',github_media_write_denied:'توکن سرور مجوز نوشتن در مخزن Main-website ندارد. فایل بارگذاری شده و ثبت در GitHub را می‌توانید دوباره امتحان کنید.',image_requires_1200_square_or_1600_collage:'اسلاید باید ۱۲۰۰×۱۲۰۰ و تصویر کلاژ ۱۶۰۰×۱۲۰۰ پیکسل باشد.',media_required_upload_and_finalize:'رسانه‌های لازم و کلاژ را ابتدا بارگذاری کنید.',description_length_invalid:'توضیح حداقل ۴۰ نویسه باشد و از محدودیت شبکه بیشتر نشود.',publish_provider_not_configured:'اتصال انتشار روی سرور پیکربندی نشده است.'};
Object.assign(errors,{publish_permission_denied:'مجوز انتشار مستقیم این حساب کافی نیست یا اعتبار اتصال تمام شده است.',publish_connection_check_failed:'بررسی اتصال سرور انجام نشد؛ تنظیمات انتشار مستقیم را بررسی کنید.',publish_provider_rejected:'شبکه درخواست را نپذیرفت؛ نتیجهٔ قبلی را پیش از هر ارسال بررسی کنید.',publish_media_processing_failed:'پردازش رسانه در شبکه ناموفق بود؛ نیازمند بررسی است.'});
export default function NewsWorkspace({report,token,onRefresh}:{report:WorkspaceReport;token:string;onRefresh:()=>void}){
 const brief=briefValue(report.creative_brief),[platform,setPlatform]=useState<Platform>('instagram'),[kind,setKind]=useState<MediaKind>('image');
 const initial=(p:Platform,k:MediaKind)=>report.dispatches?.find(d=>d.platform===p&&d.kind===k)||defaultCopy(report,p,k);
 const [copy,setCopy]=useState<Record<string,{description:string;hashtags:string}>>({}),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[approved,setApproved]=useState(false),[postUrl,setPostUrl]=useState('');
 const [batchResults,setBatchResults]=useState<BatchResult[]>([]);
 const [communityPreview,setCommunityPreview]=useState<string[]>([]);
 const [videoTitle,setVideoTitle]=useState(report.title.slice(0,100));
 const [videoDescription,setVideoDescription]=useState(report.subtitle||report.title);
 const [videoResults,setVideoResults]=useState<string[]>([]);
 const [receipts,setReceipts]=useState<{destination:string;status:string;post_url:string|null;detail:string|null}[]>([]);
 const [connections,setConnections]=useState<Record<string,{configured:boolean;verified:boolean;windsor_configured?:boolean}>|null>(null);
 const key=platform+kind,draft=copy[key]||initial(platform,kind),job=report.dispatches?.find(d=>d.platform===platform&&d.kind===kind),locked=!!job&&job.status!=='draft',legacy=kind==='image'&&report.publications.some(p=>p.platform===platform&&['published','processing'].includes(p.status));
 const latest=(k:MediaKind,slot:number)=>report.media?.find(m=>m.kind===k&&m.slot===slot&&m.status==='ready');
 const imageUrls=[0,1,2,3,4,5].map((slot)=>latest('image',slot)?.public_url||(slot===5?report.image_url:report.carousel_urls?.[slot]));
 async function api(path:string,body:unknown){const r=await fetch('/api/admin/access-manager/news/'+path,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'request_failed');return data;}
 async function refreshReceipts(){const result=await api('video-social',{action:'status',assetId:report.id});setReceipts(result.rows);}
 useEffect(()=>{let live=true;api('video-social',{action:'status',assetId:report.id}).then(result=>{if(live)setReceipts(result.rows);}).catch(()=>{});return ()=>{live=false;};},[report.id,token]);
 async function publishExtra(network:'youtube'|'reddit'){
  const messages:string[]=[];
  try{
   const groups:string[]=network==='reddit'?(await api('video-social',{action:'memberships',assetId:report.id})).communities:[''];
   if(network==='reddit'){setCommunityPreview(groups);if(!groups.length)messages.push('Reddit · No joined communities');}
   for(const community of groups){
    const label=community?'r/'+community:'YouTube';
    try{
     const outcome=await api('video-social',{action:'publish',network,community,assetId:report.id,approved,title:videoTitle,description:videoDescription});
     messages.push(label+' · '+(outcome.detail||outcome.status));
     if(/RATELIMIT|http_429/i.test(outcome.detail||'')){messages.push('Reddit · Rate limit reached; remaining communities pending');break;}
    }catch(e){messages.push(label+' · '+(e instanceof Error?e.message:'publish_unavailable'));}
   }
  }catch(e){messages.push(network+' · '+(e instanceof Error?e.message:'publish_unavailable'));}
  setVideoResults(old=>[...old,...messages]);await refreshReceipts();
 }
 // Continue only previously owner-approved containers. Never retry a final creation with an uncertain result.
 const pending=report.dispatches?.filter(d=>d.status==='processing'&&d.provider_state?.phase==='waiting-media')??[];
 const pendingKey=pending.map(d=>d.platform+':'+d.kind).join(',');
 useEffect(()=>{
  if(!pendingKey||busy)return;
  let cancelled=false;
  const timer=setTimeout(()=>void (async()=>{
   for(const item of pending){if(cancelled)break;try{await api('workspace',{action:'reconcile',assetId:report.id,platform:item.platform,kind:item.kind});}catch{/* The persisted job stays available for owner reconciliation. */}}
   if(!cancelled)onRefresh();
  })(),10000);
  return ()=>{cancelled=true;clearTimeout(timer);};
 },[pendingKey,report,busy,token]);
 async function run(action:()=>Promise<void>){setBusy(true);setMessage('');try{await action();}catch(e){const code=e instanceof Error?e.message:'request_failed';setMessage(errors[code]||`عملیات انجام نشد: ${code}`);onRefresh();}finally{setBusy(false);}}
 async function upload(file:File,k:MediaKind,slot:number){await run(async()=>{setMessage('در حال بارگذاری رسانه…');const init=await api('media',{action:'prepare',assetId:report.id,filename:file.name,type:file.type,size:file.size,kind:k,slot});const response=await fetch(init.uploadUrl,{method:'PUT',headers:{'Content-Type':file.type,'x-upsert':'false'},body:file});if(!response.ok)throw Error('upload_failed');setMessage('در حال بررسی فایل و ثبت در GitHub…');await api('media',{action:'finalize',assetId:report.id,mediaId:init.mediaId});setMessage('رسانه در GitHub ثبت شد.');onRefresh();});}
 async function uploadZip(file:File){await run(async()=>{
  setMessage('در حال بررسی فایل ZIP و ابعاد تصاویر…');
  const files=await newsImagesFromZip(file);
  for(let slot=0;slot<files.length;slot++){
   const image=files[slot];
   setMessage('در حال بارگذاری تصویر '+(slot+1)+' از ۶…');
   const init=await api('media',{action:'prepare',assetId:report.id,filename:image.name,type:image.type,size:image.size,kind:'image',slot});
   const response=await fetch(init.uploadUrl,{method:'PUT',headers:{'Content-Type':image.type,'x-upsert':'false'},body:image});
   if(!response.ok)throw Error('upload_failed');
   setMessage('در حال تأیید و ثبت تصویر '+(slot+1)+' از ۶ در GitHub…');
   await api('media',{action:'finalize',assetId:report.id,mediaId:init.mediaId});
  }
  setMessage('هر شش تصویر از ZIP بارگذاری و در GitHub ثبت شدند.');
  onRefresh();
 });}
 async function send(action:string){await run(async()=>{const result=await api('workspace',{action,assetId:report.id,platform,kind,...draft,approved,url:postUrl});setMessage(action==='save'?'پیش‌نویس ذخیره شد.':action==='verify'?'لینک انتشار ثبت و کارت خبر به‌روز شد.':result.status==='submitted'?'ارسال ثبت شد؛ نتیجه را در شبکه بررسی و لینک پست را ثبت کنید.':'نتیجهٔ ارسال نامشخص است؛ پیش از هر اقدامی شبکه را بررسی کنید.');setApproved(false);onRefresh();});}
 async function publishAll(mediaKind:MediaKind){await run(async()=>{
 const copies=Object.fromEntries(newsDestinations.map(p=>[p,copy[p+mediaKind]||initial(p,mediaKind)]));
 setMessage('در حال ارسال به Instagram، Facebook و LinkedIn…');setBatchResults([]);
 setVideoResults([]);
 const [batch]=await Promise.allSettled([
   api('workspace',{action:'publish-all',assetId:report.id,kind:mediaKind,copies,approved}),
   ...(mediaKind==='video'?[publishExtra('youtube'),publishExtra('reddit')]:[])
 ]);
 if(batch.status==='rejected')throw batch.reason;
 const result=batch.value;
 setBatchResults(result.results);setMessage('نتیجهٔ ارسال در هر شبکه در زیر نمایش داده شده است.');setApproved(false);onRefresh();
 });}
 const statusLabels:Record<string,string>={submitted:'ارسال ثبت شد؛ لینک پست را بررسی کنید',published:'منتشرشده',processing:'در حال ارسال؛ دوباره ارسال نمی‌شود',unknown:'نتیجه نامشخص؛ ابتدا پست موجود را بررسی کنید',existing_published:'قبلاً منتشرشده؛ دوباره ارسال نشد',existing_processing:'ارسال قبلی در جریان است',blocked:'ارسال انجام نشد',draft_save_failed:'ذخیرهٔ پیش‌نویس ناموفق',changed_refresh_required:'وضعیت تغییر کرده؛ تازه‌سازی کنید'};
 return <details style={{marginTop:16}}><summary style={{fontWeight:700,cursor:'pointer'}}>پیش‌نمایش پیش‌نویس، رسانه‌ها و انتشار</summary>
 <div style={{fontSize:14,lineHeight:1.8,paddingTop:16}}>
 <section aria-label="اتصال مستقیم شبکه‌ها" style={{padding:12,background:'#eef6f3',borderRadius:8,marginBottom:16}}>
 <strong>انتشار مستقیم با مسیر جایگزین Windsor</strong>
 <p>ابتدا API مستقیم شبکه امتحان می‌شود؛ در نبود توکن یا رد قطعی مجوز، Windsor همان محتوا را ارسال می‌کند. نتیجهٔ نامشخص باعث ارسال مجدد نمی‌شود.</p>
 <button type="button" disabled={busy} onClick={()=>void run(async()=>{const result=await api('workspace',{action:'provider-status'});setConnections(result.connections);})}>بررسی اتصال حساب‌ها</button>
 {connections&&<ul>{newsDestinations.map(p=><li key={p}>{p}: {connections[p]?.verified?'هویت حساب بررسی شد؛ مجوز انتشار هنگام ارسال کنترل می‌شود':connections[p]?.configured?'تنظیمات موجود است؛ اعتبار یا مجوز حساب نیازمند بررسی است':connections[p]?.windsor_configured?'انتشار مستقیم متصل نیست؛ Windsor به‌عنوان جایگزین آماده است':'حساب انتشار هنوز متصل نشده است'}{connections[p]?.configured&&connections[p]?.windsor_configured?' · جایگزین Windsor فعال':''}</li>)}</ul>}
 </section>
 <section aria-label="پیش‌نمایش خبر" style={{background:'#f5faf8',padding:16,borderRadius:12}}>
 <h4 dir="auto">{brief.website?.title||report.title}</h4><p dir="auto" style={{whiteSpace:'pre-wrap'}}>{brief.website?.summary||report.subtitle}</p>
 {brief.claim_limitations&&<p dir="auto">{brief.claim_limitations}</p>}
  <label style={{display:'block',margin:'12px 0',padding:12,border:'1px solid #c9d9d4',borderRadius:8}}>
  <strong>آپلود یک فایل ZIP شامل ۶ تصویر</strong>
  <input type="file" accept=".zip,application/zip,application/x-zip-compressed" aria-label="بارگذاری ZIP پنج اسلاید و یک کلاژ" disabled={busy} style={{display:'block',maxWidth:'100%',marginTop:8}} onChange={e=>{const f=e.target.files?.[0];if(f)void uploadZip(f);e.target.value='';}}/>
  <span style={{display:'block',fontSize:12}}>پنج عکس ۱۲۰۰×۱۲۰۰ به ترتیب نام فایل‌ها (01 تا 05) و یک کلاژ ۱۶۰۰×۱۲۰۰. حداکثر ۸ مگابایت برای هر JPEG.</span>
 </label>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>{[0,1,2,3,4,5].map(slot=><figure key={slot} style={{margin:0,border:'1px solid #dbe5ed',padding:12,borderRadius:8}}>
 {safeUrl(imageUrls[slot])?<img src={safeUrl(imageUrls[slot])} alt={slot===5?'کلاژ خبر':brief.slides?.[slot]?.headline||`اسلاید ${slot+1}`} style={{width:'100%',height:'auto',borderRadius:6}}/>:<div style={{padding:24,background:'#e4efeb',textAlign:'center'}}>رسانه هنوز بارگذاری نشده</div>}
 <figcaption>{slot===5?'۶. کلاژ نهایی':`${slot+1}. ${brief.slides?.[slot]?.headline||'اسلاید'}`}</figcaption>
 {slot<5&&<><p dir="auto">{brief.slides?.[slot]?.detail}</p>{brief.slides?.[slot]?.visual&&<details><summary>طرح تصویر</summary><p dir="auto">{brief.slides[slot].visual}</p></details>}</>}
 {latest('image',slot)?.github_path&&<a href={`https://github.com/dehghoon/Main-website/blob/main/${latest('image',slot)?.github_path}`} target="_blank" rel="noreferrer">ثبت‌شده در GitHub</a>}
 </figure>)}</div>
 <p>فایل ZIP باید شامل پنج اسلاید برای Instagram و یک کلاژ برای Facebook و LinkedIn باشد. نام فایل‌ها ترتیب اسلایدها را مشخص می‌کند.</p>
 <h4>ویدیو</h4>{safeUrl(latest('video',0)?.public_url)&&<video controls preload="metadata" src={safeUrl(latest('video',0)?.public_url)} style={{width:'100%',maxHeight:400}}/>}
 <label>MP4 · حداکثر ۸۰ مگابایت<input type="file" accept="video/mp4" aria-label="بارگذاری ویدیو" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f,'video',0);e.target.value='';}}/></label>
 {latest('video',0)?.github_path&&<p><a href={`https://github.com/dehghoon/Main-website/blob/main/${latest('video',0)?.github_path}`} target="_blank" rel="noreferrer">ویدیو در GitHub</a></p>}
 {report.media?.filter(m=>!m.github_path).map(m=><p key={m.id}>{m.filename} · ثبت در GitHub تکمیل نشده <button type="button" disabled={busy} onClick={()=>void run(async()=>{await api('media',{action:'finalize',assetId:report.id,mediaId:m.id});setMessage('ثبت در GitHub تکمیل شد.');onRefresh();})}>تکمیل ثبت</button></p>)}
 </section>
 <section aria-label="انتشار جداگانه شبکه‌ها" style={{paddingTop:20}}><h4>توضیح، هشتگ و انتشار هر شبکه</h4>
 <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{(['instagram','facebook','linkedin'] as Platform[]).map(p=><button key={p} type="button" aria-pressed={platform===p} disabled={busy} onClick={()=>{setPlatform(p);setApproved(false);setPostUrl('');}}>{p}</button>)}</div>
 <div style={{display:'flex',gap:8,marginTop:8}}>{(['image','video'] as MediaKind[]).map(k=><button type="button" key={k} aria-pressed={kind===k} disabled={busy} onClick={()=>{setKind(k);setApproved(false);setPostUrl('');}}>{k==='image'?'پست عکس':'پست ویدیو'}</button>)}</div>
 <p>متن پیشنهادی از پیش‌نویس همین خبر تهیه شده؛ پیش از انتشار آن را بررسی و ویرایش کنید.</p>
 <label style={{display:'block'}}>توضیح<textarea dir="auto" rows={8} value={draft.description} disabled={busy||locked||legacy} onChange={e=>{setApproved(false);setCopy({...copy,[key]:{...draft,description:e.target.value}});}} style={{width:'100%',boxSizing:'border-box',fontSize:14}}/></label>
 <label style={{display:'block'}}>هشتگ‌ها<textarea dir="auto" rows={2} value={draft.hashtags} disabled={busy||locked||legacy} onChange={e=>{setApproved(false);setCopy({...copy,[key]:{...draft,hashtags:e.target.value}});}} style={{width:'100%',boxSizing:'border-box',fontSize:14}}/></label>
 <details open><summary>پیش‌نمایش پست {platform}</summary><p dir="auto" style={{whiteSpace:'pre-wrap'}}>{captionParts(draft.description,draft.hashtags)}</p></details>
 <p>{captionParts(draft.description,draft.hashtags).length} / {captionLimit(platform)} · وضعیت: {job?.status||'پیش‌نویس'}</p>
 {legacy&&<p>انتشار قبلی این خبر در همین شبکه ثبت شده؛ ارسال دوباره مسدود است.</p>}
 {!locked&&!legacy&&<button type="button" disabled={busy} onClick={()=>void send('save')}>ذخیرهٔ پیش‌نویس {platform}</button>}
 <label style={{display:'block',margin:'12px 0'}}><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/> متن و رسانه را برای مقصدهای دکمهٔ انتخاب‌شده تأیید می‌کنم.</label>
 <div style={{display:'flex',gap:12,flexWrap:'wrap'}}><button type="button" disabled={busy||!approved} onClick={()=>void publishAll('image')}>انتشار عکس در هر سه شبکه</button><button type="button" disabled={busy||!approved} onClick={()=>void publishAll('video')}>انتشار ویدیو در هر پنج شبکه</button></div>
 <p>هر دکمه با متن و هشتگ مخصوص هر شبکه ارسال می‌کند. ارسال‌های ثبت‌شده یا نامشخص دوباره ارسال نمی‌شوند.</p>
 {report.dispatches?.filter(d=>['processing','submitted','unknown'].includes(d.status)).map(d=><p key={d.platform+d.kind}>{d.platform} · {d.kind==='image'?'عکس':'ویدیو'} · {d.status==='processing'?'در حال آماده‌سازی؛ ادامهٔ پردازش به‌صورت خودکار بررسی می‌شود':d.status==='submitted'?'ارسال ثبت شده؛ لینک در حال بررسی است':'نتیجه نامشخص؛ ارسال دوباره مسدود است'} <button type="button" disabled={busy} onClick={()=>void run(async()=>{const result=await api('workspace',{action:'reconcile',assetId:report.id,platform:d.platform,kind:d.kind});setMessage(result.status==='published'?'انتشار تأیید شد و لینک خبر به‌روز شد.':result.status==='processing'?'رسانه هنوز در شبکه در حال پردازش است.':'وضعیت بررسی شد؛ اگر لینک تأیید نشد، همان پست موجود را در شبکه بررسی کنید.');onRefresh();})}>بررسی نتیجهٔ همین ارسال</button></p>)}
 {batchResults.length>0&&<ul aria-label="نتیجهٔ انتشار در سه شبکه">{batchResults.map(r=><li key={r.platform}>{r.platform}: {statusLabels[r.status]||r.status}{r.error&&<> · {errors[r.error]||r.error}</>}</li>)}</ul>}

 <section><h4>YouTube @linkoteq · Reddit u/Linkoteq</h4>
 <button type="button" disabled={busy} onClick={()=>void run(async()=>{const result=await api('video-social',{action:'connection-status'});setVideoResults((['youtube','reddit'] as const).map(network=>{const s=result[network];return network+' · '+(s.verified?'Connection verified':s.error||'Connection check failed')+(s.missing?.length?' · Missing: '+s.missing.join(', '):'');}));})}>Test YouTube / Reddit Connection</button>
 <p>ویدیوی مربعی یا عمودی تا سه دقیقه برای Shorts ارسال می‌شود. ویدیوهای دیگر به‌صورت عادی بارگذاری می‌شوند. در Reddit لینک ویدیو به انجمن‌های عضو ارسال می‌شود و نتیجهٔ هر انجمن جدا ثبت می‌شود.</p>
 <details><summary>اتصال حساب‌های انتشار در Vercel</summary>
 <p>در تنظیمات Production پروژهٔ main-website، برای هر حساب سه متغیر سروری CLIENT_ID، CLIENT_SECRET و REFRESH_TOKEN را با پیشوند YOUTUBE_ یا REDDIT_ ثبت و دوباره دپلوی کنید. توکن Google باید دسترسی youtube.upload و youtube.readonly برای کانال @linkoteq داشته باشد. برای Reddit دسترسی‌های identity، mysubreddits، read و submit روی حساب u/Linkoteq لازم است.</p>
 </details>
 <label>عنوان ویدیو <input maxLength={100} disabled={busy} value={videoTitle} onChange={e=>{setApproved(false);setVideoTitle(e.target.value);}}/></label>
 <label>توضیح YouTube <textarea maxLength={5000} disabled={busy} value={videoDescription} onChange={e=>{setApproved(false);setVideoDescription(e.target.value);}}/></label>
 <button type="button" disabled={busy} onClick={()=>void run(async()=>{const result=await api('video-social',{action:'memberships',assetId:report.id});setCommunityPreview(result.communities);setMessage(result.communities.length+' انجمن');})}>نمایش انجمن‌های عضو</button>
 {communityPreview.length>0&&<p dir="ltr">{communityPreview.map(n=>'r/'+n).join(' · ')}</p>}
 {(['youtube','reddit'] as const).map(network=><button key={network} type="button" disabled={busy||!approved} onClick={()=>void run(async()=>{setVideoResults([]);await publishExtra(network);setApproved(false);})}>انتشار ویدیو · {network}</button>)}
 {videoResults.map((line,i)=><p key={i} dir="auto">{line}</p>)}
 {receipts.map(r=><p key={r.destination} dir="auto">{r.destination} · {r.detail||r.status} {r.post_url&&<a href={r.post_url} target="_blank" rel="noreferrer">مشاهدهٔ پست</a>}</p>)}
 </section>
 {job?.error_message&&<p dir="auto">{job.error_message}</p>}
 {job&&['submitted','unknown','published'].includes(job.status)&&<div><p>برای جلوگیری از ارسال تکراری، پست موجود را در حساب شبکه بررسی کنید و لینک همان پست را ثبت کنید.</p>{job.external_post_id&&<p dir="ltr">Post ID: {job.external_post_id}</p>}{safeUrl(job.external_post_url)&&<p><a href={safeUrl(job.external_post_url)}>مشاهدهٔ پست ثبت‌شده</a></p>}<input type="url" dir="ltr" aria-label="لینک پست منتشرشده" value={postUrl} onChange={e=>setPostUrl(e.target.value)} placeholder="https://…" style={{width:'100%',boxSizing:'border-box'}}/><button type="button" disabled={busy||!postUrl} onClick={()=>void send('verify')}>ثبت لینک پست و به‌روزرسانی خبر</button></div>}
 <p>YouTube: انتشار تا تأیید هویت کانال متصل فعال نیست.</p>
 </section>
 {message&&<p role="status" style={{padding:12,background:'#eef6f3'}}>{message}</p>}
 </div></details>;
}
