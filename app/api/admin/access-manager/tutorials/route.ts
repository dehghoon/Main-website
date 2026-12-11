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
 return Response.json({drafts:r.data,queue:queue.data},{headers:privateHeaders});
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
