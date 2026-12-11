import {keywordOpportunities} from '@/lib/seo/keyword-opportunities';
import {geoVisibility,geoOpportunitySnapshots,type GeoObservation,type GeoAssessment} from '@/lib/seo/geo';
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
 return {schema:1,engine:r.engine,generated_at:new Date(r.generated_at).toISOString(),pages,publicResearch};
}
export async function GET(request:Request){try{
 const {db}=await seoContext(request,true);
 const [own,technical,workflow,market,visits,geo,geoReviews]=await Promise.all([
  db.from('seo_weekly_reports').select('period_start,period_end,generated_at,status,sources,recommendations').order('period_start',{ascending:false}).limit(4),
  readLighthouseArtifacts('linkoteq-competitor-lighthouse',validateCompetitorAudit,2).then(a=>({audits:a,error:null})).catch(()=>({audits:[],error:'competitor_audit_unavailable'})),
  competitorAuditStatus().catch(()=>null),
  db.from('competitor_market_reports').select('payload').order('generated_at',{ascending:false}).limit(2),
  db.from('competitor_latest_visits').select('report_month,url,country,visits,source,status').order('report_month',{ascending:false}).order('url').order('country').limit(targets.length*3*2),
  db.from('geo_visibility_observations').select('id,topic,query_text,engine,market,mention_found,citation_found,citation_url,evidence_url,observed_at,source').order('observed_at',{ascending:false}).limit(500),
  db.from('geo_opportunity_assessments').select('id,topic,market,product_relevance,technical_readiness,commercial_value,independent_evidence,evidence_url,assessor_notes,assessed_at').order('assessed_at',{ascending:false}).limit(300)
 ]);
 // Limit private Google data to the existing verified owner route. Never send it to GitHub.
 const geoRows=(geo.data||[]) as GeoObservation[],geoAssessments=(geoReviews.data||[]) as GeoAssessment[];
 const reports=(own.data||[]).map(r=>({period_start:r.period_start,period_end:r.period_end,generated_at:r.generated_at,status:r.status,ga4:r.sources?.ga4,searchConsole:r.sources?.searchConsole,recommendations:Array.isArray(r.recommendations)?r.recommendations.filter((x:any)=>['ga4','searchConsole'].includes(x.source)):[]}));
 return Response.json({geoObservations:geoRows,geoVisibility:geo.error?[]:geoVisibility(geoRows),geoOpportunities:geo.error||geoReviews.error?[]:geoOpportunitySnapshots(geoRows,geoAssessments),geoError:!!(geo.error||geoReviews.error),keywordOpportunities:keywordOpportunities(reports,(market.data||[]).map(x=>x.payload)),targets,reports,workflow,monthlyVisits:visits.data||[],monthlyVisitsError:!!visits.error,marketReports:market.error?[]:(market.data||[]).map(x=>x.payload),marketError:market.error?'market_storage_unavailable':null,googleError:own.error?'seo_reports_unavailable':null,...technical},{headers:privateHeaders});
}catch(e){return seoError(e);}}

export async function POST(request:Request){try{
 await seoContext(request);
 const body=await request.json();if(body?.action!=='run-audit')throw Error('seo_invalid_action');
 try{return Response.json({status:await runCompetitorAudit()},{headers:privateHeaders});}
 catch(e){if(e instanceof Error&&e.message==='seo_github_access_required')return Response.json({status:'manual_audit_required'},{headers:privateHeaders});throw e;}
}catch(e){return seoError(e);}}
