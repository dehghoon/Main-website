import {createClient} from '@supabase/supabase-js';
import {requireCommandCenterOwner} from '@/lib/command-center/server';
import {unzipSync} from 'fflate';
export const privateHeaders={'Cache-Control':'private, no-store',Vary:'Authorization'};
export async function seoContext(request:Request,runner=false){
 const root=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!root||!key)throw Error('seo_server_not_configured');
 const authorization=request.headers.get('authorization')||'';
 let service=false;
 if(runner){try{
  const token=authorization.startsWith('Bearer ')?authorization.slice(7):'';
  const claims=JSON.parse(Buffer.from(token.split('.')[1]||'','base64url').toString());
  if(claims.role==='service_role'){
   const check=await fetch(root+'/rest/v1/seo_weekly_reports?select=period_start&limit=0',{method:'HEAD',headers:{apikey:key,Authorization:authorization},cache:'no-store',signal:AbortSignal.timeout(10000)});service=check.ok;
  }
 }catch{service=false;}}
 if(!service)await requireCommandCenterOwner(authorization);
 return {db:createClient(root,key,{auth:{persistSession:false,autoRefreshToken:false}}),root,key};
}
export function seoError(e:unknown){const code=e instanceof Error?e.message:'';const known=/^(authentication_required|forbidden|seo_[a-z_]+)$/.test(code)?code:'seo_request_failed';return Response.json({error:known},{status:known==='authentication_required'?401:known==='forbidden'?403:503,headers:privateHeaders});}
const tokens=()=>[process.env.COMMAND_CENTER_GITHUB_WRITE_TOKEN,process.env.GPT7_GITHUB_TOKEN,process.env.WORKBOOK_GITHUB_TOKEN].filter((v):v is string=>!!v);
async function githubResponse(path:string,method='GET',body?:unknown){
 for(const token of [...new Set(tokens())]){
  const r=await fetch('https://api.github.com/repos/dehghoon/Main-website'+path,{method,headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if([401,403,404].includes(r.status))continue;
  if(!r.ok&&r.status!==302)throw Error('seo_github_request_failed');return r;
 }throw Error('seo_github_access_required');
}
export async function runLighthouse(){await githubResponse('/actions/workflows/seo-weekly-audit.yml/dispatches','POST',{ref:'main'});}
const allowed=new Set(['https://www.linkoteq.com/','https://www.linkoteq.com/tools','https://www.linkoteq.com/blog',...['snow-load','w-section','3d-model','wind-load','seismic','2d-analysis','wood-design','concrete-beam'].map(slug=>'https://www.linkoteq.com/tools/'+slug),'https://www.linkoteq.com/knowledge/ai-structural-engineering','https://www.linkoteq.com/learning/workbooks']);
export type AuditPage={url:string;strategy:string;scores?:Record<string,number|null>;issues?:{id:string;title:string;description:string;savingsMs:number}[];error?:string};
export type Audit={schema:number;engine:string;generated_at:string;pages:AuditPage[]};
export function validateAudit(input:unknown):Audit{
 const r=input as Audit;
 if(!r||r.schema!==1||r.engine!=='Lighthouse 13.6.0'||!Number.isFinite(Date.parse(r.generated_at))||!Array.isArray(r.pages)||r.pages.length>10)throw Error('seo_invalid_audit');
 const seen=new Set();
 const pages=r.pages.map(p=>{
  const id=p.url+p.strategy;if(!allowed.has(p.url)||!['mobile','desktop'].includes(p.strategy)||seen.has(id))throw Error('seo_invalid_audit');seen.add(id);
  if(p.error)return {url:p.url,strategy:p.strategy,error:'lighthouse_audit_failed'};
  const scores:Record<string,number|null>={};for(const k of ['performance','accessibility','best-practices','seo']){const n=p.scores?.[k];if(n!==null&&(typeof n!=='number'||!Number.isFinite(n)||n<0||n>100))throw Error('seo_invalid_audit');scores[k]=n;}
  return {url:p.url,strategy:p.strategy,scores,issues:(p.issues||[]).slice(0,15).map(i=>({id:String(i.id).slice(0,100),title:String(i.title).slice(0,300),description:String(i.description).slice(0,1000),savingsMs:Number.isFinite(i.savingsMs)?i.savingsMs:0}))};
 });return {schema:1,engine:r.engine,generated_at:new Date(r.generated_at).toISOString(),pages};
}
export async function latestLighthouse(){
 const listing=await (await githubResponse('/actions/artifacts?name=linkoteq-seo-lighthouse&per_page=5')).json();
 const artifact=listing.artifacts?.find((a:{expired:boolean;workflow_run?:{head_branch?:string}})=>!a.expired&&a.workflow_run?.head_branch==='main');if(!artifact)return null;
 if(!Number.isSafeInteger(artifact.id)||!Number.isSafeInteger(artifact.workflow_run?.id)||artifact.size_in_bytes>2000000)throw Error('seo_invalid_audit');
 const archive=await githubResponse('/actions/artifacts/'+artifact.id+'/zip');
 const location=archive.headers.get('location');if(!location)throw Error('seo_audit_download_failed');
 const u=new URL(location);if(u.protocol!=='https:'||u.username||u.password||!(u.hostname.endsWith('.blob.core.windows.net')||u.hostname.endsWith('.githubusercontent.com')))throw Error('seo_audit_download_failed');
 // The signed blob request never carries the GitHub token.
 const response=await fetch(u,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok||Number(response.headers.get('content-length'))>2000000)throw Error('seo_audit_download_failed');
 const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>2000000)throw Error('seo_invalid_audit');
 const files=unzipSync(bytes,{filter:file=>file.name==='summary.json'&&file.originalSize<1000000});
 if(!files['summary.json'])throw Error('seo_invalid_audit');
 return {run_id:artifact.workflow_run.id,payload:validateAudit(JSON.parse(new TextDecoder().decode(files['summary.json'])))};
}

/** Read a bounded, separately named public-audit artifact without altering the SEO audit path. */
export async function readLighthouseArtifacts<T>(name:string,validate:(input:unknown)=>T,limit=2){
 if(name!=='linkoteq-competitor-lighthouse'||limit<1||limit>2)throw Error('seo_invalid_audit');
 const listing=await (await githubResponse('/actions/artifacts?name='+name+'&per_page=10')).json();
 const selected=(listing.artifacts||[]).filter((a:any)=>a.name===name&&!a.expired&&a.workflow_run?.head_branch==='main').slice(0,limit);
 const results:{run_id:number;payload:T}[]=[];
 for(const artifact of selected){
  if(!Number.isSafeInteger(artifact.id)||!Number.isSafeInteger(artifact.workflow_run?.id)||artifact.size_in_bytes>2000000)throw Error('seo_invalid_audit');
  const archive=await githubResponse('/actions/artifacts/'+artifact.id+'/zip');
  const location=archive.headers.get('location');if(!location)throw Error('seo_audit_download_failed');
  const u=new URL(location);if(u.protocol!=='https:'||u.username||u.password||!(u.hostname.endsWith('.blob.core.windows.net')||u.hostname.endsWith('.githubusercontent.com')))throw Error('seo_audit_download_failed');
  const response=await fetch(u,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok||Number(response.headers.get('content-length'))>2000000)throw Error('seo_audit_download_failed');
  const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>2000000)throw Error('seo_invalid_audit');
  const files=unzipSync(bytes,{filter:file=>file.name==='summary.json'&&file.originalSize<1000000});
  if(!files['summary.json'])throw Error('seo_invalid_audit');
  results.push({run_id:artifact.workflow_run.id,payload:validate(JSON.parse(new TextDecoder().decode(files['summary.json'])))});
 }
 return results;
}

// Separate from the Monday SEO workflow. Only the owner endpoint can dispatch it.
const competitorWorkflow='/actions/workflows/competitor-weekly-audit.yml';
export async function competitorAuditStatus(){
 const data=await (await githubResponse(competitorWorkflow+'/runs?branch=main&per_page=5')).json();
 const runs=Array.isArray(data.workflow_runs)?data.workflow_runs:[];
 const active=runs.find((r:any)=>['queued','in_progress','waiting','requested','pending'].includes(r.status));
 const run=active||runs[0];if(!run)return null;
 return {id:Number(run.id),status:String(run.status),conclusion:run.conclusion?String(run.conclusion):null,created_at:String(run.created_at),active:!!active};
}
export async function runCompetitorAudit(){
 const status=await competitorAuditStatus();
 if(status?.active)return 'audit_already_running';
 await githubResponse(competitorWorkflow+'/dispatches','POST',{ref:'main'});
 return 'audit_started';
}
