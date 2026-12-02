import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
const root=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,windsor=Deno.env.get('WINDSOR_API_KEY');
const db=createClient(root,key,{auth:{persistSession:false}});
const configs={facebook:{connector:'facebook_organic',account:'1469341496252250'},instagram:{connector:'instagram',account:'17841466780429234'},linkedin:{connector:'linkedin_organic',account:'10945024'}};
const reply=(body:unknown,status=200)=>Response.json(body,{status});
function resultId(v:unknown,p:string,depth=0):string{
 if(depth>7||v==null)return '';
 if(typeof v==='string'){try{return resultId(JSON.parse(v),p,depth+1);}catch{return /^(urn:li:(share|ugcPost):\d+|\d{8,}_\d{8,})$/.test(v)?v:'';}}
 if(Array.isArray(v)){for(const x of v){const id=resultId(x,p,depth+1);if(id)return id;}return '';}
 if(typeof v!=='object')return '';const o=v as Record<string,unknown>;if(o.error||o.errors||o.success===false)return '';
 for(const name of ['post_id','postId','media_id','id','urn']){const value=String(o[name]??'');if(p==='linkedin'&&/^urn:li:(share|ugcPost):\d+$/.test(value))return value;if(p==='facebook'&&/^\d{8,}(_\d{8,})?$/.test(value))return value;if(p==='instagram'&&/^\d{12,}$/.test(value))return value;}
 for(const n of ['data','result','response','post','output']){const id=resultId(o[n],p,depth+1);if(id)return id;}return '';
}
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
 if(!windsor)return reply({error:'publish_provider_not_configured'},503);
 const b=await req.json().catch(()=>({}));if(b.health===true)return reply({ready:true,platforms:Object.keys(configs)});
 const {data:job}=await db.from('news_manual_dispatches').select('*').eq('id',b.id).maybeSingle();
 if(!job||job.status!=='draft')return reply({error:'publish_already_claimed'},409);
 const cfg=configs[job.platform as keyof typeof configs];if(!cfg)return reply({error:'publish_platform_unavailable'},400);
 const {data:media}=await db.from('news_workspace_media').select('*').eq('asset_id',job.asset_id).eq('status','ready').order('created_at',{ascending:false});
 const newest=(kind:string,slot:number)=>media?.find(m=>m.kind===kind&&m.slot===slot)?.public_url;
 const urls=job.kind==='video'?[newest('video',0)]:job.platform==='instagram'?[0,1,2,3,4].map(s=>newest('image',s)):[newest('image',5)];
 if(urls.some(u=>typeof u!=='string'||!u.startsWith(root+'/storage/v1/object/public/blog-media/news-command-center/'+job.asset_id+'/'))||!newest('image',5))return reply({error:'media_required_upload_and_finalize'},400);
 const caption=[job.description,job.hashtags].filter(Boolean).join('\n\n');
 if(job.description.trim().length<40||caption.length>({instagram:2200,linkedin:3000,facebook:63206}[job.platform as keyof typeof configs]))return reply({error:'description_length_invalid'},400);
 if(job.kind==='image'){
  // Cancel the legacy pending job before claiming this owner-directed dispatch.
  const {error}=await db.from('ai_news_social_publications').update({status:'blocked',error_message:'Handled by owner-directed workspace'}).eq('asset_id',job.asset_id).eq('platform',job.platform).in('status',['pending','failed','blocked']);
  if(error)return reply({error:'publish_legacy_queue_unavailable'},503);
  const {data:old}=await db.from('ai_news_social_publications').select('status').eq('asset_id',job.asset_id).eq('platform',job.platform).maybeSingle();
  if(old&&['processing','published'].includes(old.status))return reply({error:'existing_publication_requires_reconciliation'},409);
 }
 const {data:claimed,error}=await db.from('news_manual_dispatches').update({status:'processing',media_urls:urls,approved_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','draft').eq('updated_at',job.updated_at).select('id').maybeSingle();
 if(error||!claimed)return reply({error:'publish_already_claimed'},409);
 let action:string,params:Record<string,unknown>;
 if(job.kind==='video'){action='create_video_post';params=job.platform==='instagram'?{video_url:urls[0],caption}:job.platform==='linkedin'?{video_url:urls[0],commentary:caption}:{video_url:urls[0],description:caption};}
 else if(job.platform==='instagram'){action='create_carousel_post';params={image_urls:urls,caption};}
 else{action=job.platform==='facebook'?'create_photo_post':'create_image_post';params=job.platform==='facebook'?{image_url:urls[0],caption}:{image_url:urls[0],commentary:caption};}
 try{
 const endpoint=new URL(`https://connectors.windsor.ai/${cfg.connector}/actions`);endpoint.searchParams.set('api_key',windsor);
 const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({account:cfg.account,action,params}),signal:AbortSignal.timeout(180000)});
 const payload=await response.json().catch(()=>null),id=response.ok?resultId(payload,job.platform):'';
 const status=id?'submitted':'unknown';
 const {error:saved}=await db.from('news_manual_dispatches').update({status,external_post_id:id||null,error_message:id?null:'Provider result uncertain. Check the network before any further action.',updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','processing');
 if(saved)return reply({error:'publish_result_save_uncertain'},503);
 const card=id?await db.rpc('news_confirm_publication',{dispatch_id:job.id,post_url:null}):null;
 return reply({status,external_post_id:id||null,website:card?.error?'reconciliation_required':id?'updated':'unchanged'});
 }catch{
 await db.from('news_manual_dispatches').update({status:'unknown',error_message:'Connection ended. Reconcile the existing post; do not resend.',updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','processing');
 return reply({status:'unknown'});
 }
});
