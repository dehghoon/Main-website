// Native platform clients. Secrets never cross the owner-only Edge boundary.
export type Network = 'instagram'|'facebook'|'linkedin';
export type Kind = 'image'|'video';
export type State = {phase:string; container_id?:string; media_urn?:string; external_id?:string; provider?:'direct'|'windsor'};
export type Job = {platform:Network;kind:Kind;description:string;hashtags:string};
export type Config = {root:string;metaToken:string;pageId:string;instagramId:string;graphVersion:string;linkedinToken:string;organizationId:string;linkedinVersion:string;enabled:boolean};
export function configuration(get:(name:string)=>string|undefined):Config {
 return {root:get('SUPABASE_URL')||'',metaToken:get('META_PAGE_ACCESS_TOKEN')||'',pageId:get('FACEBOOK_PAGE_ID')||'',instagramId:get('INSTAGRAM_ACCOUNT_ID')||'',graphVersion:get('META_GRAPH_VERSION')||'v25.0',linkedinToken:get('LINKEDIN_ACCESS_TOKEN')||'',organizationId:get('LINKEDIN_ORGANIZATION_ID')||'',linkedinVersion:get('LINKEDIN_API_VERSION')||'202609',enabled:get('NEWS_DIRECT_PUBLISH_ENABLED')==='true'};
}
export function missing(c:Config,p:Network):string[] {
 const names=p==='linkedin'?[['LINKEDIN_ACCESS_TOKEN',c.linkedinToken],['LINKEDIN_ORGANIZATION_ID',c.organizationId]]:[['META_PAGE_ACCESS_TOKEN',c.metaToken],['FACEBOOK_PAGE_ID',c.pageId],...(p==='instagram'?[['INSTAGRAM_ACCOUNT_ID',c.instagramId]]:[])];
 const absent=names.filter(([,v])=>!v).map(([n])=>n);
 if(!c.enabled)absent.push('NEWS_DIRECT_PUBLISH_ENABLED');
 if(p==='linkedin'&&(!/^\d+$/.test(c.organizationId)||!/^20\d{4}$/.test(c.linkedinVersion)))absent.push('LINKEDIN_CONFIGURATION');
 if(p!=='linkedin'&&(!/^\d+$/.test(c.pageId)||!/^v\d+\.0$/.test(c.graphVersion)||p==='instagram'&&!/^\d+$/.test(c.instagramId)))absent.push('META_CONFIGURATION');
 return [...new Set(absent)];
}
export class DirectError extends Error {constructor(public code:string){super(code);}}
const fail=(code:string):never=>{throw new DirectError(code);};
const numeric=(v:unknown)=>typeof v==='string'&&/^\d+$/.test(v)?v:fail('publish_invalid_provider_id');
export function sourceUrl(value:string,c:Config,assetId:string){
 const u=new URL(value),root=new URL(c.root);
 if(u.protocol!=='https:'||u.origin!==root.origin||!u.pathname.startsWith('/storage/v1/object/public/blog-media/news-command-center/'+assetId+'/')||u.search||u.hash||u.username||u.password)fail('media_untrusted_url');
 return u.href;
}
export function linkedinUploadUrl(value:string){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!(u.hostname==='www.linkedin.com'||u.hostname==='api.linkedin.com'||u.hostname.endsWith('.licdn.com')))fail('publish_invalid_upload_url');
 return u.href;
}
export async function readMedia(response:Response,kind:Kind):Promise<Uint8Array<ArrayBuffer>>{
 if(!response.ok||!response.body)fail('media_unavailable');
 const limit=kind==='image'?8*1024*1024:80*1024*1024;
 if(Number(response.headers.get('content-length'))>limit)fail('media_too_large');
 const reader=response.body!.getReader(),chunks:Uint8Array[]=[];let length=0;
 for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>limit){await reader.cancel();fail('media_too_large');}chunks.push(value);}
 const bytes=new Uint8Array(length);let offset=0;for(const b of chunks){bytes.set(b,offset);offset+=b.length;}
 if(kind==='video'){
  if(bytes.length<12||String.fromCharCode(...bytes.slice(4,8))!=='ftyp')fail('media_real_mp4_required');
 }else{
  if(bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)fail('media_real_jpeg_required');
  let i=2,valid=false;
  while(i+8<bytes.length){if(bytes[i++]!==255)continue;let marker=bytes[i++];while(marker===255)marker=bytes[i++];if(marker===217||marker===218)break;if(marker===0||marker===1||marker>=208&&marker<=215)continue;const size=(bytes[i]<<8)|bytes[i+1];if(size<2||i+size>bytes.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){const height=(bytes[i+3]<<8)|bytes[i+4],width=(bytes[i+5]<<8)|bytes[i+6];if(width<256||height<256||width>4096||height>4096)fail('media_dimensions_invalid');valid=true;break;}i+=size;}
  if(!valid)fail('media_dimensions_missing');
 }
 return bytes;
}
export class DirectPublisher {
 constructor(private c:Config,private request:typeof fetch=fetch){}
 private async json(url:string,token:string,body?:unknown,extra:Record<string,string>={}){
  const r=await this.request(url,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...extra},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(45000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok||data?.error){
   // Record only numeric provider diagnostics; never log tokens, URLs, captions or raw responses.
   if(new URL(url).hostname==='graph.facebook.com'){
    const code=Number.isSafeInteger(data?.error?.code)?data.error.code:null;
    const subcode=Number.isSafeInteger(data?.error?.error_subcode)?data.error.error_subcode:null;
    console.warn(JSON.stringify({event:'news_meta_api_rejected',operation:new URL(url).pathname.endsWith('/videos')?'video': 'graph',http_status:r.status,code,subcode}));
   }
   const authRejected=((r.status===401||r.status===403)&&!!(data?.error?.code||data?.code))||([400,401,403].includes(r.status)&&[10,190,200].includes(data?.error?.code));
   fail(authRejected?'publish_permission_denied':'publish_provider_rejected');
  }
  return {data,response:r};
 }
 private graph(path:string,body?:unknown){return this.json('https://graph.facebook.com/'+this.c.graphVersion+'/'+path,this.c.metaToken,body);}
 private li(path:string,body?:unknown){return this.json('https://api.linkedin.com/rest/'+path,this.c.linkedinToken,body,{'LinkedIn-Version':this.c.linkedinVersion,'X-Restli-Protocol-Version':'2.0.0'});}
 async verify(p:Network){
  if(missing(this.c,p).length)return {configured:false,verified:false,missing:missing(this.c,p)};
  try{
   if(p==='linkedin'){
    const {data}=await this.li('organizations/'+this.c.organizationId);
    if(String(data?.id)!==this.c.organizationId)fail('publish_account_mismatch');
   }else{
    const {data}=await this.graph(this.c.pageId+'?fields=id,name,instagram_business_account');
    if(data?.id!==this.c.pageId||p==='instagram'&&data?.instagram_business_account?.id!==this.c.instagramId)fail('publish_account_mismatch');
   }
   return {configured:true,verified:true,missing:[]};
  }catch(e){return {configured:true,verified:false,missing:[],error:e instanceof DirectError?e.code:'publish_connection_failed'};}
 }
 async bytes(url:string,kind:Kind){return readMedia(await this.request(url,{redirect:'error',signal:AbortSignal.timeout(45000)}),kind);}
 async videoRange(url:string,start:number,end:number,total?:number){
  const r=await this.request(url,{headers:{Range:`bytes=${start}-${end}`},redirect:'error',signal:AbortSignal.timeout(45000)});
  const m=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get('content-range')||'');
  if(r.status!==206||!m||Number(m[1])!==start||Number(m[2])!==end||!Number.isSafeInteger(Number(m[3]))||Number(m[3])>80*1024*1024||Number(m[3])<=end||(total!==undefined&&Number(m[3])!==total)){await r.body?.cancel();fail('media_range_invalid');}
  const reader=r.body?.getReader();if(!reader)throw new DirectError('media_unavailable');
  const bytes=new Uint8Array(end-start+1);let offset=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>bytes.length)fail('media_range_invalid');bytes.set(value,offset);offset+=value.length;}}finally{await reader.cancel();}
  if(offset!==bytes.length)fail('media_range_invalid');
  return {bytes,total:Number(m![3])};
 }
 async videoSize(url:string){
  const {bytes,total}=await this.videoRange(url,0,11);
  if(String.fromCharCode(...bytes.slice(4,8))!=='ftyp')fail('media_real_mp4_required');
  return total;
 }
 async prepare(job:Job,urls:string[],persist:(s:State)=>Promise<void>):Promise<State>{
  const caption=[job.description.replace(/\\n/g,'\n'),job.hashtags].filter(Boolean).join('\n\n');
  if(job.platform==='facebook'){
   if(job.kind==='image')return {phase:'waiting-media'};
   const {data}=await this.graph(this.c.pageId+'/video_reels',{upload_phase:'start'});
   const id=numeric(data?.video_id),u=new URL(String(data?.upload_url||''));
   if(u.protocol!=='https:'||u.hostname!=='rupload.facebook.com'||u.username||u.password||u.port||u.hash||!u.pathname.endsWith('/'+id))fail('publish_invalid_upload_url');
   await persist({phase:'preparing',container_id:id,provider:'direct'});
   const response=await this.request(u.href,{method:'POST',headers:{Authorization:'OAuth '+this.c.metaToken,file_url:urls[0]},redirect:'error',signal:AbortSignal.timeout(45000)});
   const result=await response.json().catch(()=>null);
   if(!response.ok||result?.success!==true){
    console.warn(JSON.stringify({event:'news_meta_reel_upload_rejected',http_status:response.status,code:Number.isSafeInteger(result?.error?.code)?result.error.code:null}));
    fail('publish_reel_upload_failed');
   }
   const state:State={phase:'waiting-media',container_id:id,provider:'direct'};await persist(state);return state;
  }
  if(job.platform==='instagram'){
   let container:string;
   if(job.kind==='video'){
    const {data}=await this.graph(this.c.instagramId+'/media',{media_type:'REELS',video_url:urls[0],caption,share_to_feed:true});container=numeric(data?.id);
   }else{
    const children:string[]=[];
    for(const url of urls){const {data}=await this.graph(this.c.instagramId+'/media',{image_url:url,is_carousel_item:true});children.push(numeric(data?.id));}
    const {data}=await this.graph(this.c.instagramId+'/media',{media_type:'CAROUSEL',children:children.join(','),caption});container=numeric(data?.id);
   }
   const state={phase:'waiting-media',container_id:container};await persist(state);return state;
  }
  const owner='urn:li:organization:'+this.c.organizationId;
  if(job.kind==='image'){
   const bytes=await this.bytes(urls[0],'image');
   const {data}=await this.li('images?action=initializeUpload',{initializeUploadRequest:{owner}}),value=data?.value;
   if(!/^urn:li:image:[\w-]+$/.test(value?.image||''))fail('publish_invalid_provider_id');
   await persist({phase:'preparing',media_urn:value.image});
   const upload=await this.request(linkedinUploadUrl(value.uploadUrl),{method:'PUT',headers:{Authorization:`Bearer ${this.c.linkedinToken}`,'Content-Type':'application/octet-stream'},body:bytes,redirect:'error',signal:AbortSignal.timeout(45000)});
   if(!upload.ok)fail('publish_upload_failed');
   const state={phase:'waiting-media',media_urn:value.image};await persist(state);return state;
  }
  const size=await this.videoSize(urls[0]);
  const {data}=await this.li('videos?action=initializeUpload',{initializeUploadRequest:{owner,fileSizeBytes:size,uploadCaptions:false,uploadThumbnail:false}}),value=data?.value;
  if(!/^urn:li:video:[\w-]+$/.test(value?.video||'')||!Array.isArray(value?.uploadInstructions)||!value.uploadInstructions.length)fail('publish_invalid_upload_instructions');
  await persist({phase:'preparing',media_urn:value.video});
  const partIds:string[]=[];let offset=0;
  for(const part of value.uploadInstructions){
   if(!Number.isInteger(part.firstByte)||!Number.isInteger(part.lastByte)||part.firstByte!==offset||part.lastByte<offset||part.lastByte>=size||part.lastByte-offset+1>8*1024*1024)fail('publish_invalid_upload_instructions');
   const {bytes}=await this.videoRange(urls[0],offset,part.lastByte,size);
   const r=await this.request(linkedinUploadUrl(part.uploadUrl),{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:bytes,redirect:'error',signal:AbortSignal.timeout(45000)});
   const etag=r.headers.get('etag');if(!r.ok||!etag)throw new DirectError('publish_upload_failed');partIds.push(etag.replace(/^"|"$/g,''));offset=part.lastByte+1;
  }
  if(offset!==size)fail('publish_invalid_upload_instructions');
  await this.li('videos?action=finalizeUpload',{finalizeUploadRequest:{video:value.video,uploadToken:value.uploadToken??'',uploadedPartIds:partIds}});
  const state={phase:'waiting-media',media_urn:value.video};await persist(state);return state;
 }
 async ready(job:Job,state:State){
  if(job.platform==='facebook')return true;
  if(job.platform==='instagram'){
   const {data}=await this.graph(numeric(state.container_id)+'?fields=status_code');
   if(data?.status_code==='FINISHED')return true;
   if(['ERROR','EXPIRED','PUBLISHED'].includes(data?.status_code))fail('publish_container_requires_reconciliation');
   return false;
  }
  if(!/^urn:li:(image|video):[\w-]+$/.test(state.media_urn||''))fail('publish_invalid_provider_id');
  const {data}=await this.li((job.kind==='image'?'images/':'videos/')+encodeURIComponent(state.media_urn!));
  if(data?.status==='AVAILABLE')return true;
  if(['PROCESSING_FAILED','FAILED','WAITING_UPLOAD'].includes(data?.status))fail('publish_media_processing_failed');
  return false;
 }
 async publish(job:Job,urls:string[],state:State):Promise<string>{
  const caption=[job.description.replace(/\\n/g,'\n'),job.hashtags].filter(Boolean).join('\n\n');
  if(job.platform==='instagram'){
   const {data}=await this.graph(this.c.instagramId+'/media_publish',{creation_id:numeric(state.container_id)});return numeric(data?.id);
  }
  if(job.platform==='facebook'){
   if(job.kind==='video'){
    const id=numeric(state.container_id);
    const {data}=await this.graph(this.c.pageId+'/video_reels',{upload_phase:'finish',video_id:id,video_state:'PUBLISHED',description:caption});
    if(data?.success!==true)fail('publish_provider_rejected');
    return id;
   }
   const {data}=await this.graph(this.c.pageId+'/photos',{url:urls[0],caption,published:true});
   const id=data?.post_id||data?.id;if(typeof id!=='string'||!/^\d+(_\d+)?$/.test(id))fail('publish_invalid_provider_id');return id;
  }
  const {response}=await this.li('posts',{author:'urn:li:organization:'+this.c.organizationId,commentary:caption,visibility:'PUBLIC',distribution:{feedDistribution:'MAIN_FEED',targetEntities:[],thirdPartyDistributionChannels:[]},content:{media:{id:state.media_urn,title:job.description.split('\n')[0].slice(0,200)}},lifecycleState:'PUBLISHED',isReshareDisabledByAuthor:false});
  const id=response.headers.get('x-restli-id');if(!/^urn:li:(share|ugcPost):\d+$/.test(id||''))fail('publish_invalid_provider_id');return id!;
 }
 async permalink(job:Job,id:string):Promise<string|null>{
  try{
   if(job.platform==='linkedin'){
    if(!/^urn:li:(share|ugcPost):\d+$/.test(id))return null;
    const {data}=await this.li('posts/'+encodeURIComponent(id));
    return data?.id===id&&data?.lifecycleState==='PUBLISHED'?'https://www.linkedin.com/feed/update/'+id+'/':null;
   }
   const {data}=await this.graph(id+'?fields='+(job.platform==='instagram'?'id,permalink':'id,permalink_url'));
   const value=job.platform==='instagram'?data?.permalink:data?.permalink_url;
   if(!value)return null;const url=new URL(value);
   const hosts=job.platform==='instagram'?['instagram.com','www.instagram.com']:['facebook.com','www.facebook.com'];
   return url.protocol==='https:'&&!url.username&&!url.password&&hosts.includes(url.hostname)?url.href:null;
  }catch{return null;}
 }
}
