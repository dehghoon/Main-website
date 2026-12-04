import {seoContext,seoError,privateHeaders,readLighthouseArtifacts,competitorAuditStatus,runCompetitorAudit} from '@/lib/seo/server';
import targets from '@/scripts/seo/competitors.json';
export const maxDuration=120;
const categories=['performance','accessibility','best-practices','seo'];
const metrics=['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift','speed-index'];
function validateCompetitorAudit(input:unknown){
 const r=input as any;
 if(!r||r.schema!==1||r.engine!=='Lighthouse 13.6.0'||!Number.isFinite(Date.parse(r.generated_at))||!Array.isArray(r.pages)||r.pages.length>targets.length*2)throw Error('seo_invalid_audit');
 const seen=new Set<string>();
 const pages=r.pages.map((p:any)=>{
  const target=targets.find(t=>t.url===p?.url);const id=p?.url+'|'+p?.strategy;
  if(!target||!['mobile','desktop'].includes(p.strategy)||seen.has(id))throw Error('seo_invalid_audit');seen.add(id);
  const base={url:target.url,name:target.name,baseline:!!target.baseline,strategy:p.strategy};
  if(p.error)return {...base,error:'lighthouse_audit_failed'};
  const scores=Object.fromEntries(categories.map(k=>{const n=p.scores?.[k];if(n!==null&&(typeof n!=='number'||!Number.isFinite(n)||n<0||n>100))throw Error('seo_invalid_audit');return [k,n];}));
  const values=Object.fromEntries(metrics.map(k=>{const n=p.metrics?.[k];if(n!==null&&(typeof n!=='number'||!Number.isFinite(n)||n<0))throw Error('seo_invalid_audit');return [k,n];}));
  const issues=Array.isArray(p.issues)?p.issues.slice(0,30).map((i:any)=>({id:String(i.id).slice(0,100),title:String(i.title).slice(0,300),description:String(i.description).slice(0,1000),savingsMs:Number.isFinite(i.savingsMs)?i.savingsMs:0})):[];
  return {...base,scores,metrics:values,issues};
 });
 const publicResearch=(Array.isArray(r.publicResearch)?r.publicResearch:[]).slice(0,targets.length).flatMap((item:any)=>{
  const target=targets.find(t=>t.url===item?.url);if(!target)return [];
  const safeURL=(value:unknown)=>{try{const u=new URL(String(value));const h=(s:string)=>s.toLowerCase().replace(/^www\./,'');return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&h(u.hostname)===h(new URL(target.url).hostname)?u.href:null;}catch{return null;}};
  const strings=(a:unknown,n:number,max:number)=>Array.isArray(a)?a.filter(x=>typeof x==='string').slice(0,n).map(x=>x.slice(0,max)):[];
  const observed=(Array.isArray(item.pages)?item.pages:[]).slice(0,3).flatMap((p:any)=>{const url=safeURL(p?.url);if(!url)return [];return [{url,title:String(p.title||'').slice(0,220),description:String(p.description||'').slice(0,400),headings:strings(p.headings,18,180),topics:strings(p.topics,20,80),prices:strings(p.prices,8,180),pricing:safeURL(p.pricing),products:safeURL(p.products)}];});
  return [{url:target.url,pages:observed,status:observed.length?'observed':'unavailable'}];
 });
 const market=r.marketData;
 const num=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
 const marketData=market?.source==='DataForSEO Labs'&&Number.isFinite(Date.parse(market.generated_at))?{
  source:'DataForSEO Labs',generated_at:new Date(market.generated_at).toISOString(),
  status:['disabled','credentials_missing','invalid_targets','completed','partial'].includes(market.status)?market.status:'unavailable',
  rows:(Array.isArray(market.rows)?market.rows:[]).slice(0,22).flatMap((row:any)=>{
   const target=targets.find(t=>t.url===row?.url);
   if(!target||!['CA','US'].includes(row.country))return [];
   return [{url:target.url,country:row.country,domain:new URL(target.url).hostname.replace(/^www\./,''),status:['ready','domain_scope_mismatch','provider_error','not_requested'].includes(row.status)?row.status:'unavailable',organicKeywords:num(row.organicKeywords),organicTraffic:num(row.organicTraffic),cost:num(row.cost),keywords:(Array.isArray(row.keywords)?row.keywords:[]).slice(0,100).flatMap((k:any)=>typeof k?.keyword==='string'?[{keyword:k.keyword.slice(0,240),position:num(k.position),volume:num(k.volume)}]:[])}];
  })
 }:undefined;
 return {schema:1,engine:r.engine,generated_at:new Date(r.generated_at).toISOString(),pages,publicResearch,marketData};
}
export async function GET(request:Request){try{
 const {db}=await seoContext(request);
 const [own,technical,workflow]=await Promise.all([
  db.from('seo_weekly_reports').select('period_start,period_end,generated_at,status,sources,recommendations').order('period_start',{ascending:false}).limit(4),
  readLighthouseArtifacts('linkoteq-competitor-lighthouse',validateCompetitorAudit,2).then(a=>({audits:a,error:null})).catch(()=>({audits:[],error:'competitor_audit_unavailable'})),
  competitorAuditStatus().catch(()=>null)
 ]);
 // Limit private Google data to the existing verified owner route. Never send it to GitHub.
 const reports=(own.data||[]).map(r=>({period_start:r.period_start,period_end:r.period_end,generated_at:r.generated_at,status:r.status,ga4:r.sources?.ga4,searchConsole:r.sources?.searchConsole,recommendations:Array.isArray(r.recommendations)?r.recommendations.filter((x:any)=>['ga4','searchConsole'].includes(x.source)):[]}));
 return Response.json({targets,reports,workflow,googleError:own.error?'seo_reports_unavailable':null,...technical},{headers:privateHeaders});
}catch(e){return seoError(e);}}

export async function POST(request:Request){try{
 await seoContext(request);
 const body=await request.json();if(body?.action!=='run-audit')throw Error('seo_invalid_action');
 try{return Response.json({status:await runCompetitorAudit()},{headers:privateHeaders});}
 catch(e){if(e instanceof Error&&e.message==='seo_github_access_required')return Response.json({status:'manual_audit_required'},{headers:privateHeaders});throw e;}
}catch(e){return seoError(e);}}
