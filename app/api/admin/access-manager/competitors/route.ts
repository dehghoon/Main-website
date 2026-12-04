import {seoContext,seoError,privateHeaders,readLighthouseArtifacts} from '@/lib/seo/server';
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
 return {schema:1,engine:r.engine,generated_at:new Date(r.generated_at).toISOString(),pages};
}
export async function GET(request:Request){try{
 const {db}=await seoContext(request);
 const [own,technical]=await Promise.all([
  db.from('seo_weekly_reports').select('period_start,period_end,generated_at,status,sources,recommendations').order('period_start',{ascending:false}).limit(4),
  readLighthouseArtifacts('linkoteq-competitor-lighthouse',validateCompetitorAudit,2).then(a=>({audits:a,error:null})).catch(()=>({audits:[],error:'competitor_audit_unavailable'}))
 ]);
 // Limit private Google data to the existing verified owner route. Never send it to GitHub.
 const reports=(own.data||[]).map(r=>({period_start:r.period_start,period_end:r.period_end,generated_at:r.generated_at,status:r.status,ga4:r.sources?.ga4,searchConsole:r.sources?.searchConsole,recommendations:Array.isArray(r.recommendations)?r.recommendations.filter((x:any)=>['ga4','searchConsole'].includes(x.source)):[]}));
 return Response.json({targets,reports,googleError:own.error?'seo_reports_unavailable':null,...technical},{headers:privateHeaders});
}catch(e){return seoError(e);}}
