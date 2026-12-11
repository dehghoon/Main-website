import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {configuration,missing,DirectPublisher} from '../news-manual-publish/direct.ts';
import type {Network,Job,State} from '../news-manual-publish/direct.ts';
const root=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(root,key,{auth:{persistSession:false}});
const config=configuration(n=>Deno.env.get(n)),publisher=new DirectPublisher(config);
const reply=(body:unknown,status=200)=>Response.json(body,{status});
Deno.serve(async req=>{
 if(req.method!=='POST')return reply({error:'POST_only'},405);
 if(req.headers.get('authorization')!=='Bearer '+key)return reply({error:'forbidden'},403);
 const b=await req.json().catch(()=>({}));
 if(typeof b.id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.id))return reply({error:'invalid_dispatch'},400);
 const {data:d,error}=await db.from('workbook_tutorial_dispatches').select('*').eq('id',b.id).maybeSingle();
 if(error||!d)return reply({error:'dispatch_unavailable'},404);
 if(!['linkedin','facebook','instagram'].includes(d.platform))return reply({error:'connection_pending'},503);
 const platform=d.platform as Network,job:Job={platform,kind:'video',description:d.description,hashtags:''};
 if(missing(config,platform).length)return reply({error:'connection_pending'},503);
 const {data:t}=await db.from('workbook_tutorial_drafts').select('status').eq('id',d.tutorial_id).maybeSingle();
 if(t?.status!=='approved'||!d.approved_at)return reply({error:'approval_required'},403);
 if(d.external_post_id&&['submitted','published','unknown'].includes(d.status)){
  const url=await publisher.permalink(job,d.external_post_id);
  if(url)await db.from('workbook_tutorial_dispatches').update({status:'published',external_post_url:url,updated_at:new Date().toISOString()}).eq('id',d.id);
  return reply({status:url?'published':d.status,external_post_url:url});
 }
 const resume=d.status==='processing'&&d.provider_state?.phase==='waiting-media';
 if(d.status!=='draft'&&!resume)return reply({error:'reconciliation_required'},409);
 let url:string;
 try{const u=new URL(d.video_url);if(u.origin!==new URL(root).origin||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!u.pathname.startsWith('/storage/v1/object/public/blog-media/workbook-tutorials/'+d.tutorial_id+'/'))throw Error();url=u.href;await publisher.videoSize(url);}catch{return reply({error:'invalid_video'},400);}
 const {data:claim}=await db.from('workbook_tutorial_dispatches').update({status:'processing',provider_state:{...d.provider_state,phase:'checking'},updated_at:new Date().toISOString()}).eq('id',d.id).eq('status',d.status).eq('updated_at',d.updated_at).select('id').maybeSingle();
 if(!claim)return reply({error:'already_claimed'},409);
 async function persist(state:State){const r=await db.from('workbook_tutorial_dispatches').update({provider_state:state,updated_at:new Date().toISOString()}).eq('id',d.id).eq('status','processing');if(r.error)throw Error('state_save_failed');}
 let id:string|null=null;
 try{
  const state=resume?d.provider_state:await publisher.prepare(job,[url],persist);
  if(!await publisher.ready(job,state)){await persist({...state,phase:'waiting-media'});return reply({status:'processing'});}
  await persist({...state,phase:'publishing'});
  id=await publisher.publish(job,[url],state);
  const r=await db.from('workbook_tutorial_dispatches').update({status:'submitted',external_post_id:id,updated_at:new Date().toISOString()}).eq('id',d.id).eq('status','processing');
  if(r.error)throw Error('receipt_save_failed');
  const link=await publisher.permalink(job,id);
  if(link)await db.from('workbook_tutorial_dispatches').update({status:'published',external_post_url:link,updated_at:new Date().toISOString()}).eq('id',d.id);
  return reply({status:link?'published':'submitted',external_post_id:id,external_post_url:link});
 }catch{await db.from('workbook_tutorial_dispatches').update({status:'unknown',...(id?{external_post_id:id}:{}),updated_at:new Date().toISOString()}).eq('id',d.id).eq('status','processing');return reply({status:'unknown',error:'reconciliation_required'},502);}
});
