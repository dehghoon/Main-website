import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {configuration,missing,DirectPublisher,DirectError,sourceUrl} from './direct.ts';
import {WindsorPublisher,fallbackAllowed,windsorPermalink} from './windsor.ts';
import type {Network,Job,State} from './direct.ts';
const root=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(root,key,{auth:{persistSession:false}});
const config=configuration(n=>Deno.env.get(n)),publisher=new DirectPublisher(config);
const windsor=new WindsorPublisher(Deno.env.get('WINDSOR_API_KEY')||'');
const networks:Network[]=['instagram','facebook','linkedin'];
const reply=(body:unknown,status=200)=>Response.json(body,{status});
const safeError=(e:unknown)=>e instanceof DirectError?e.code:'publish_connection_failed';
Deno.serve(async req=>{
 if(req.method!=='POST')return reply({error:'POST_only'},405);
 // A rotated, still-valid service JWT may differ from the runtime's default key.
 // Verify both its role and its signature/authorization at PostgREST, never just decode it.
 const authorization=req.headers.get('authorization')||'';
 if(authorization!==`Bearer ${key}`){
  try{
   const token=authorization.startsWith('Bearer ')?authorization.slice(7):'';
   const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   if(claims.role!=='service_role')return reply({error:'forbidden'},403);
   const verified=await fetch(root+'/rest/v1/news_manual_dispatches?select=id&limit=0',{method:'HEAD',headers:{apikey:key,Authorization:authorization},signal:AbortSignal.timeout(10000)});
   if(!verified.ok)return reply({error:'forbidden'},403);
  }catch{return reply({error:'forbidden'},403);}
 }

 const b=await req.json().catch(()=>({}));
 if(b.health===true){
  const connections=Object.fromEntries(await Promise.all(networks.map(async p=>[p,{...(b.verify===true?await publisher.verify(p):{configured:missing(config,p).length===0,verified:false,missing:missing(config,p)}),windsor_configured:windsor.configured(),windsor_action_available:b.verify===true?await windsor.available({platform:p,kind:'image',description:'',hashtags:''}):false}])));
  return reply({provider:'direct-with-windsor-fallback',connections});
 }
 if(typeof b.id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.id))return reply({error:'invalid_dispatch'},400);
 const {data:job,error:lookup}=await db.from('news_manual_dispatches').select('*').eq('id',b.id).maybeSingle();
 if(lookup)return reply({error:'publish_database_unavailable'},503);
 if(!job)return reply({error:'invalid_dispatch'},404);
 if(!networks.includes(job.platform)||!['image','video'].includes(job.kind))return reply({error:'publish_platform_unavailable'},400);
 const platform=job.platform as Network;
 const useWindsor=missing(config,platform).length>0&&config.enabled&&windsor.configured();
 if(missing(config,platform).length&&!useWindsor)return reply({error:'publish_provider_not_configured',platform,provider:'direct'},503);
 // Reconciliation never creates another social post. Resume only a prepared media container.
 if(b.reconcile===true&&['submitted','published','unknown'].includes(job.status)&&job.external_post_id){
  const url=job.provider_state?.provider==='windsor'?(windsorPermalink(platform,job.external_post_id)||job.external_post_url||await publisher.permalink(job as Job,job.external_post_id)):await publisher.permalink(job as Job,job.external_post_id);
  const {error}=await db.rpc('news_confirm_publication',{dispatch_id:job.id,post_url:url});
  return reply({status:url&&!error?'published':job.status,external_post_id:job.external_post_id,external_post_url:url,website:error?'reconciliation_required':'updated'});
 }
 const resume=b.reconcile===true&&job.status==='processing'&&job.provider_state?.phase==='waiting-media';
 if(!resume&&job.status!=='draft')return reply({error:'publish_already_claimed'},409);
 const {data:media,error:mediaError}=await db.from('news_workspace_media').select('*').eq('asset_id',job.asset_id).eq('status','ready').order('created_at',{ascending:false});
 if(mediaError)return reply({error:'media_unavailable'},503);
 const newest=(kind:string,slot:number)=>media?.find(m=>m.kind===kind&&m.slot===slot)?.public_url;
 const urls:string[]=resume?job.media_urls:job.kind==='video'?[newest('video',0)]:platform==='instagram'?[0,1,2,3,4].map(s=>newest('image',s)):[newest('image',5)];
 try{
  if(!Array.isArray(urls)||urls.length!==(job.kind==='image'&&platform==='instagram'?5:1)||urls.some(u=>typeof u!=='string')||!newest('image',5))throw new DirectError('media_required_upload_and_finalize');
  for(const url of urls)sourceUrl(url,config,job.asset_id);
  sourceUrl(newest('image',5),config,job.asset_id);
  const caption=[job.description,job.hashtags].filter(Boolean).join('\n\n');
  if(typeof job.description!=='string'||job.description.trim().length<40||caption.length>({instagram:2200,linkedin:3000,facebook:63206}[platform]))throw new DirectError('description_length_invalid');
  if(!resume){
   // Validate the actual first-party bytes, not a file suffix or a successful HEAD.
   for(const url of [...new Set([...urls,newest('image',5)])]){
    if(job.kind==='video'&&urls.includes(url))await publisher.videoSize(url);
    else await publisher.bytes(url,'image');
   }
   if(job.kind==='image'){
    const {error}=await db.from('ai_news_social_publications').update({status:'blocked',error_message:'Handled by owner-directed direct API workspace'}).eq('asset_id',job.asset_id).eq('platform',platform).in('status',['pending','failed','blocked']);
    if(error)return reply({error:'publish_legacy_queue_unavailable'},503);
    const {data:old,error:oldError}=await db.from('ai_news_social_publications').select('status').eq('asset_id',job.asset_id).eq('platform',platform).maybeSingle();
    if(oldError)return reply({error:'publish_legacy_queue_unavailable'},503);
    if(old&&['processing','published'].includes(old.status))return reply({error:'existing_publication_requires_reconciliation'},409);
   }
  }
 }catch(e){return reply({error:safeError(e)},400);}
 const claimState=resume?{...job.provider_state,phase:'checking'}:{phase:'preparing'};
 let claim=db.from('news_manual_dispatches').update({status:'processing',media_urls:urls,provider_state:claimState,approved_at:job.approved_at||new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',job.id).eq('status',resume?'processing':'draft').eq('updated_at',job.updated_at);
 if(resume)claim=claim.eq('provider_state->>phase','waiting-media');
 const {data:claimed,error}=await claim.select('id').maybeSingle();
 if(error||!claimed)return reply({error:'publish_already_claimed'},409);
 async function persist(state:State){
  const {error}=await db.from('news_manual_dispatches').update({provider_state:state,updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','processing');
  if(error)throw new DirectError('publish_state_save_failed');
 }
 let externalId:string|null=null,provider:'direct'|'windsor'='direct';
 async function sendWindsor(){provider='windsor';externalId=await windsor.publish(job as Job,urls,persist);}
 try{
  let state:State={phase:'preparing'};
  if(useWindsor){await sendWindsor();}else{
   try{
    state=resume?job.provider_state:await publisher.prepare(job as Job,urls,persist);
    if(!await publisher.ready(job as Job,state)){
     await persist({...state,phase:'waiting-media'});
     return reply({status:'processing',provider:'direct',resume_available:true});
    }
    await persist({...state,phase:'publishing',provider:'direct'});
    externalId=await publisher.publish(job as Job,urls,state);
   }catch(e){
    // Only an explicit authentication/permission rejection permits the alternate provider.
    // Timeouts, generic errors, malformed receipts and persisted IDs never do.
    if(!externalId&&fallbackAllowed(e)&&windsor.configured())await sendWindsor();else throw e;
   }
  }
  const {data:saved,error:saveError}=await db.from('news_manual_dispatches').update({status:'submitted',provider_state:{...state,phase:'sent',provider,external_id:externalId},external_post_id:externalId,error_message:null,updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','processing').select('id').maybeSingle();
  if(saveError||!saved)throw new DirectError('publish_result_save_uncertain');
  const url=provider==='windsor'?(windsorPermalink(platform,externalId!)||await publisher.permalink(job as Job,externalId!)):await publisher.permalink(job as Job,externalId!);
  const card=await db.rpc('news_confirm_publication',{dispatch_id:job.id,post_url:url});
  return reply({status:url&&!card.error?'published':'submitted',provider,external_post_id:externalId,external_post_url:url,website:card.error?'reconciliation_required':'updated'});
 }catch(e){
  // Neither provider is retried after an ambiguous outgoing write.
  await db.from('news_manual_dispatches').update({status:'unknown',...(externalId?{external_post_id:externalId}:{}),error_message:safeError(e)+': Reconcile the existing post; do not resend.',updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','processing');
  return reply({status:externalId?'submitted':'unknown',provider,external_post_id:externalId,error:safeError(e)});
 }
});
