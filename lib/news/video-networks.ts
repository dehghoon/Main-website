import 'server-only';
const redditRoot='https://oauth.reddit.com';
const userAgent='web:com.linkoteq.news:v1 (by /u/Linkoteq)';
function setting(name:string){
 const value=process.env[name];
 if(!value)throw Error('publish_account_not_connected');
 return value;
}
async function request(url:string,init:RequestInit={}){
 return fetch(url,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(90000)});
}
export async function credentials(network:'youtube'|'reddit'){
 const reddit=network==='reddit', prefix=reddit?'REDDIT':'YOUTUBE';
 const id=setting(prefix+'_CLIENT_ID'),secret=setting(prefix+'_CLIENT_SECRET');
 const form=new URLSearchParams({grant_type:'refresh_token',refresh_token:setting(prefix+'_REFRESH_TOKEN')});
 const headers:Record<string,string>={};
 if(reddit){headers.Authorization='Basic '+Buffer.from(id+':'+secret).toString('base64');headers['User-Agent']=userAgent;}
 else{form.set('client_id',id);form.set('client_secret',secret);}
 const res=await request(reddit?'https://www.reddit.com/api/v1/access_token':'https://oauth2.googleapis.com/token',{method:'POST',headers,body:form});
 const token=(await res.json()).access_token;
 if(!res.ok||typeof token!=='string')throw Error('publish_reconnect_required');
 const auth={Authorization:'Bearer '+token,...(reddit?{'User-Agent':userAgent}:{})};
 const identity=await request(reddit?redditRoot+'/api/v1/me':'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{headers:auth});
 const data=await identity.json();
 const name=reddit?data.name:data.items?.[0]?.snippet?.customUrl;
 if(!identity.ok){const reason=data.error?.errors?.[0]?.reason;throw Error(reason==='quotaExceeded'?'publish_quota_exceeded':identity.status===403?'publish_api_permission_denied':'publish_identity_check_failed');}
 if(name?.toLowerCase()!==(reddit?'linkoteq':'@linkoteq'))throw Error('publish_account_mismatch');
 return auth;
}
type Headers=Awaited<ReturnType<typeof credentials>>;
export async function communities(auth:Headers){
 const names=new Set<string>(),seen=new Set<string>();let after='';
 do{
  const response=await request(redditRoot+'/subreddits/mine/subscriber?limit=100&after='+encodeURIComponent(after),{headers:auth});
  const data=(await response.json()).data;
  if(!response.ok||!Array.isArray(data?.children))throw Error('publish_memberships_unavailable');
  for(const item of data.children){const name=item.data?.display_name;if(typeof name==='string'&&/^[A-Za-z0-9_]{2,21}$/.test(name)&&!name.startsWith('u_'))names.add(name);}
  after=data.after||'';
  if(after&&seen.has(after))throw Error('publish_memberships_unavailable');
  seen.add(after);
 }while(after);
 return [...names].sort();
}
export async function checkCommunity(auth:Headers,name:string){
 const res=await request(redditRoot+'/r/'+name+'/about',{headers:auth});
 const data=(await res.json()).data;
 if(!res.ok||!data?.user_is_subscriber||data.user_is_banned||data.submission_type==='self'||data.subreddit_type==='archived')throw Error('publish_community_unavailable');
}
export class Rejection extends Error {}
export async function postReddit(auth:Headers,name:string,title:string,url:string){
 const res=await request(redditRoot+'/api/submit',{method:'POST',headers:auth,body:new URLSearchParams({api_type:'json',kind:'link',sr:name,title,url,resubmit:'false'})});
 if([400,401,403,429].includes(res.status))throw new Rejection('reddit_http_'+res.status);
 const data=(await res.json()).json;
 if(Array.isArray(data?.errors)&&data.errors.length)throw new Rejection('reddit_'+String(data.errors[0][0]).replace(/[^A-Z_]/g,'').slice(0,60));
 const id=data?.data?.id;
 if(!res.ok||typeof id!=='string'||! /^[a-z0-9]+$/.test(id))throw Error('receipt_missing');
 return 'https://www.reddit.com/r/'+name+'/comments/'+id+'/';
}
export async function postYoutube(auth:Headers,title:string,description:string,url:string){
 const file=await request(url);
 if(!file.ok||!file.body)throw new Rejection('video_unavailable');
 const start=await request('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',{method:'POST',headers:{...auth,'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4'},body:JSON.stringify({snippet:{title,description,categoryId:'28'},status:{privacyStatus:'public'}})});
 const location=start.headers.get('location');
 if(!start.ok||!location)throw new Rejection('youtube_upload_session_'+start.status);
 const endpoint=new URL(location);
 if(endpoint.protocol!=='https:'||!['www.googleapis.com','youtube.googleapis.com'].includes(endpoint.hostname))throw new Rejection('youtube_upload_location');
 const bytes=await file.arrayBuffer();
 const sent=await request(endpoint.href,{method:'PUT',headers:{'Content-Type':'video/mp4'},body:bytes});
 if([400,401,403,429].includes(sent.status))throw new Rejection('youtube_http_'+sent.status);
 const id=(await sent.json()).id;
 if(!sent.ok||typeof id!=='string'||! /^[\w-]{11}$/.test(id))throw Error('receipt_missing');
 return 'https://www.youtube.com/watch?v='+id;
}

export async function connectionStatus(network:'youtube'|'reddit'){
 const prefix=network.toUpperCase();
 const missing=['CLIENT_ID','CLIENT_SECRET','REFRESH_TOKEN'].filter(k=>!process.env[prefix+'_'+k]);
 if(missing.length)return {configured:false,verified:false,missing,error:'publish_account_not_connected'};
 try{await credentials(network);return {configured:true,verified:true,missing:[]};}
 catch(e){const allowed=['publish_reconnect_required','publish_quota_exceeded','publish_api_permission_denied','publish_identity_check_failed','publish_account_mismatch'];const message=e instanceof Error?e.message:'';return {configured:true,verified:false,missing:[],error:allowed.includes(message)?message:'publish_connection_check_failed'};}
}
