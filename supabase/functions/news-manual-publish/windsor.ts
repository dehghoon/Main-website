import {DirectError} from './direct.ts';
import type {Job,Network,State} from './direct.ts';
// Company destinations only. Never accept destination IDs or credentials from the browser.
const accounts={facebook:{connector:'facebook_organic',account:'1469341496252250'},instagram:{connector:'instagram',account:'17841466780429234'},linkedin:{connector:'linkedin_organic',account:'10945024'}};
export function fallbackAllowed(error:unknown){return error instanceof DirectError&&error.code==='publish_permission_denied';}
export function windsorResult(value:unknown,platform:Network):string|null {
 const ids=new Set<string>();let bad=false;
 const valid=(id:string)=>platform==='facebook'?/^1469341496252250_\d+$/.test(id):platform==='linkedin'?/^urn:li:(share|ugcPost):\d+$/.test(id):/^\d{10,25}$/.test(id)&&id!==accounts.instagram.account;
 function walk(v:unknown,depth=0){
  if(depth>12)return;
  if(typeof v==='string'){
   // Windsor returns both structured responses and human-readable success receipts.
   if(/\b(?:error|failed|uncertain|pending|queued|processing)\b/i.test(v)){bad=true;return;}
   if(!/\bPublished\b/i.test(v))return;
   const re=platform==='linkedin'?/Post URN:\s*(urn:li:(?:share|ugcPost):\d+)/gi:platform==='facebook'?/Post id:\s*(1469341496252250_\d+)/gi:/Media id:\s*(\d{10,25})/gi;
   for(const match of v.matchAll(re))if(valid(match[1]))ids.add(match[1]);return;
  }
  if(!v||typeof v!=='object')return;
  if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return;}
  const o=v as Record<string,unknown>;
  if(o.error||o.isError===true||o.success===false||['pending','queued','processing','failed','error'].includes(String(o.status).toLowerCase()))bad=true;
  for(const [k,x] of Object.entries(o)){
   if(['post_id','media_id','id','urn','post_urn'].includes(k)&&typeof x==='string'&&valid(x))ids.add(x);
   if(['result','data','response','content','text'].includes(k))walk(x,depth+1);
  }
 }
 walk(value);return !bad&&ids.size===1?[...ids][0]:null;
}
export function windsorPlan(job:Job,urls:string[]){
 const caption=[job.description.replace(/\\n/g,'\n'),job.hashtags].filter(Boolean).join('\n\n');
 const cfg=accounts[job.platform];
 const action=job.kind==='video'?'create_video_post':job.platform==='facebook'?'create_photo_post':job.platform==='instagram'?'create_carousel_post':'create_image_post';
 const params=job.kind==='video'?(job.platform==='facebook'?{video_url:urls[0],description:caption}:job.platform==='linkedin'?{video_url:urls[0],commentary:caption}:{video_url:urls[0],caption}):job.platform==='instagram'?{image_urls:urls,caption}:job.platform==='linkedin'?{image_url:urls[0],commentary:caption}:{image_url:urls[0],caption};
 return {...cfg,action,params};
}
export function windsorPermalink(platform:Network,id:string){
 if(platform==='facebook'&&/^1469341496252250_\d+$/.test(id))return 'https://www.facebook.com/1469341496252250/posts/'+id.split('_')[1];
 if(platform==='linkedin'&&/^urn:li:(share|ugcPost):\d+$/.test(id))return 'https://www.linkedin.com/feed/update/'+id+'/';
 return null;
}
export class WindsorPublisher {
 constructor(private key:string,private request:typeof fetch=fetch){}
 configured(){return !!this.key;}
 private endpoint(platform:Network){const u=new URL('https://connectors.windsor.ai/'+accounts[platform].connector+'/actions');u.searchParams.set('api_key',this.key);return u;}
 async available(job:Job){
  if(!this.key)return false;
  try{
   const r=await this.request(this.endpoint(job.platform),{redirect:'error',signal:AbortSignal.timeout(15000)});
   const data=await r.json();const actions=Array.isArray(data)?data:data.actions||data.result;
   return r.ok&&Array.isArray(actions)&&actions.some((a:{id:string;requires_files?:boolean})=>a.id===windsorPlan(job,[]).action&&!a.requires_files);
  }catch{return false;}
 }
 async publish(job:Job,urls:string[],persist:(s:State)=>Promise<void>){
  // Schema/action discovery is read-only; it must succeed before the one outgoing write.
  if(!await this.available(job))throw new DirectError('windsor_action_unavailable');
  const {account,action,params}=windsorPlan(job,urls);
  await persist({phase:'publishing',provider:'windsor'});
  let r:Response;
  try{r=await this.request(this.endpoint(job.platform),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account,action,params}),redirect:'error',signal:AbortSignal.timeout(180000)});}catch{throw new DirectError('windsor_outcome_unknown');}
  const data=await r.json().catch(()=>null);
  const id=r.ok?windsorResult(data,job.platform):null;
  if(!id)throw new DirectError('windsor_outcome_unknown');
  return id;
 }
}
