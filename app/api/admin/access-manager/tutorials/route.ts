import {seoContext,seoError,privateHeaders} from '@/lib/seo/server';
import {getWorkbook,workbooks} from '@/lib/workbooks/catalog';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const {db}=await seoContext(request);
 const intake=await db.from('workbook_tutorial_queue').upsert(workbooks.map(w=>({workbook_id:w.id})),{onConflict:'workbook_id',ignoreDuplicates:true});
 if(intake.error)throw Error('seo_tutorial_queue_unavailable');
 const queue=await db.from('workbook_tutorial_queue').select('workbook_id,created_at').order('created_at');
 if(queue.error)throw Error('seo_tutorial_queue_unavailable');
 const r=await db.from('workbook_tutorial_drafts').select('id,week_start,workbook_id,title,package_text,status').order('week_start',{ascending:false}).limit(52);
 if(r.error)throw Error('seo_tutorial_storage_unavailable');
 const dispatches=await db.from('workbook_tutorial_dispatches').select('id,tutorial_id,platform,description,video_url,status,approved_at,external_post_url').order('updated_at',{ascending:false}).limit(260);
 if(dispatches.error)throw Error('seo_tutorial_storage_unavailable');
 return Response.json({drafts:r.data,queue:queue.data,dispatches:dispatches.data},{headers:privateHeaders});
}catch(e){return seoError(e);}}
export async function POST(request:Request){try{
 const b=await request.json();
 const {db,root,key}=await seoContext(request,b.action==='weekly-intake'||b.action==='weekly-draft');
 if(b.action==='weekly-intake'){
  const r=await db.from('workbook_tutorial_queue').upsert(workbooks.map(w=>({workbook_id:w.id})),{onConflict:'workbook_id',ignoreDuplicates:true});
  if(r.error)throw Error('seo_tutorial_queue_unavailable');
  const [q,d]=await Promise.all([db.from('workbook_tutorial_queue').select('workbook_id,created_at'),db.from('workbook_tutorial_drafts').select('workbook_id,status')]);
  if(q.error||d.error)throw Error('seo_tutorial_queue_unavailable');
  const used=new Set(d.data.filter(x=>x.status!=='archived').map(x=>x.workbook_id));
  return Response.json({queue:q.data.filter(x=>getWorkbook(x.workbook_id)&&!used.has(x.workbook_id))},{headers:privateHeaders});
 }
 if(b.action==='edit'){
  if(typeof b.id!=='string'||typeof b.title!=='string'||!b.title.trim()||b.title.length>200||typeof b.package_text!=='string'||!b.package_text.trim()||b.package_text.length>40000)return Response.json({error:'Invalid draft'},{status:400,headers:privateHeaders});
  const r=await db.from('workbook_tutorial_drafts').update({title:b.title.trim(),package_text:b.package_text}).eq('id',b.id).eq('status','draft').select('id').maybeSingle();
  return Response.json(r.data||{error:'Draft unavailable'},{status:r.error||!r.data?409:200,headers:privateHeaders});
 }
 if(b.action==='prepare-dispatch'){
  if(typeof b.id!=='string'||!['linkedin','facebook','instagram'].includes(b.platform)||typeof b.description!=='string'||b.description.trim().length<40||b.description.length>2200||typeof b.video_url!=='string'||b.video_url.length>1200)return Response.json({error:'Invalid dispatch'},{status:400,headers:privateHeaders});
  const t=await db.from('workbook_tutorial_drafts').select('id').eq('id',b.id).eq('status','approved').maybeSingle();
  if(t.error||!t.data)return Response.json({error:'Approved tutorial required'},{status:409,headers:privateHeaders});
  try{const u=new URL(b.video_url);if(u.origin!==new URL(root).origin||u.protocol!=='https:'||u.search||u.hash||u.username||u.password||!u.pathname.startsWith('/storage/v1/object/public/blog-media/workbook-tutorials/'+b.id+'/')||!u.pathname.toLowerCase().endsWith('.mp4'))throw Error();}catch{return Response.json({error:'Invalid video URL'},{status:400,headers:privateHeaders});}
  const r=await db.from('workbook_tutorial_dispatches').insert({tutorial_id:b.id,platform:b.platform,description:b.description.trim(),video_url:b.video_url,status:'draft'}).select('id').single();
  return Response.json(r.data||{error:'Dispatch already exists or unavailable'},{status:r.error?409:201,headers:privateHeaders});
 }
 if(b.action==='approve-dispatch'){
  const r=await db.from('workbook_tutorial_dispatches').update({approved_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',b.id).eq('status','draft').is('approved_at',null).select('id').maybeSingle();
  return Response.json(r.data||{error:'Dispatch unavailable'},{status:r.error||!r.data?409:200,headers:privateHeaders});
 }
 if(b.action==='dispatch'){
  if(typeof b.id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.id))return Response.json({error:'Invalid dispatch ID'},{status:400,headers:privateHeaders});
  const r=await fetch(root+'/functions/v1/workbook-tutorial-publish',{method:'POST',headers:{Authorization:'Bearer '+key,apikey:key,'Content-Type':'application/json'},body:JSON.stringify({id:b.id}),cache:'no-store',signal:AbortSignal.timeout(60000)});
  return Response.json({result:await r.json()},{status:r.status,headers:privateHeaders});
 }
 if(b.action==='approve'){
  if(typeof b.id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.id))return Response.json({error:'Invalid ID'},{status:400,headers:privateHeaders});
  const r=await db.from('workbook_tutorial_drafts').update({status:'approved'}).eq('id',b.id).eq('status','draft').select('id').maybeSingle();
  if(r.error||!r.data)return Response.json({error:'Approval unavailable'},{status:409,headers:privateHeaders});
  return Response.json({id:r.data.id},{headers:privateHeaders});
 }
 const date=typeof b.week_start==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.week_start)?new Date(b.week_start+'T00:00:00Z'):null;
 if(!date||!Number.isFinite(date.getTime())||date.getUTCDay()!==1||date.toISOString().slice(0,10)!==b.week_start||typeof b.workbook_id!=='string'||!getWorkbook(b.workbook_id)||typeof b.title!=='string'||!b.title.trim()||b.title.length>200||typeof b.package_text!=='string'||!b.package_text.trim()||b.package_text.length>40000)return Response.json({error:'Invalid tutorial draft'},{status:400,headers:privateHeaders});
 const r=await db.from('workbook_tutorial_drafts').insert({week_start:b.week_start,workbook_id:b.workbook_id,title:b.title.trim(),package_text:b.package_text,status:'draft'}).select('id').single();
 if(r.error?.code==='23505')return Response.json({error:'A draft already exists for this week'},{status:409,headers:privateHeaders});
 if(r.error)throw Error('seo_tutorial_storage_unavailable');
 return Response.json({id:r.data.id},{status:201,headers:privateHeaders});
}catch(e){return seoError(e);}}
