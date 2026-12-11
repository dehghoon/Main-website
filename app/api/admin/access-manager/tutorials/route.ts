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
 const {db}=await seoContext(request);
 const b=await request.json();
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
