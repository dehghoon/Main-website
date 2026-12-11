import {seoContext,seoError,privateHeaders} from '@/lib/seo/server';
import {geoEngines,geoMarkets,geoTopics,geoVisibility,type GeoObservation} from '@/lib/seo/geo';
export const dynamic='force-dynamic';
const bad=()=>Response.json({error:'seo_invalid_input'},{status:400,headers:privateHeaders});
function approvedEvidence(raw:unknown,engine:string){
 if(typeof raw!=='string'||raw.length>1200)return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||[...u.searchParams.keys()].some(k=>/token|key|secret|auth|session/i.test(k)))return null;
  const h=u.hostname.toLowerCase().replace(/^www\./,'');
  const domains:Record<string,string[]>={
   chatgpt:['chatgpt.com'],perplexity:['perplexity.ai'],google_ai:['google.com','google.ca'],gemini:['gemini.google.com'],claude:['claude.ai'],
   other:['chatgpt.com','perplexity.ai','google.com','google.ca','gemini.google.com','claude.ai']
  };
  return domains[engine]?.includes(h)?u.href:null;
 }catch{return null;}
}
function officialCitation(raw:unknown){
 if(typeof raw!=='string'||raw.length>1200)return null;
 try{const u=new URL(raw);return u.protocol==='https:'&&['linkoteq.com','www.linkoteq.com'].includes(u.hostname.toLowerCase())&&!u.username&&!u.password&&!u.port&&!u.hash&&!u.search?u.href:null;}catch{return null;}
}
export async function GET(request:Request){try{
 const {db}=await seoContext(request);
 const result=await db.from('geo_visibility_observations').select('id,topic,query_text,engine,market,mention_found,citation_found,citation_url,evidence_url,observed_at,source').order('observed_at',{ascending:false}).limit(500);
 if(result.error)throw Error('seo_reports_unavailable');
 const rows=(result.data||[]) as GeoObservation[];
 return Response.json({observations:rows,visibility:geoVisibility(rows),method:'manual_evidence_sample',minimumSamples:3,paidAuthorized:false},{headers:privateHeaders});
}catch(e){return seoError(e);}}
export async function POST(request:Request){try{
 const {db}=await seoContext(request);
 const raw=await request.text();if(raw.length>5000)return bad();
 const b=JSON.parse(raw);
 const topic=typeof b.topic==='string'?b.topic.trim():'';
 const query=typeof b.query==='string'?b.query.trim():'';
 const engine=b.engine,market=b.market;
 if(!geoTopics.includes(topic)&&!(topic.length>=3&&topic.length<=160))return bad();
 if(!geoEngines.includes(engine)||!geoMarkets.includes(market)||query.length<3||query.length>240||typeof b.mentionFound!=='boolean'||typeof b.citationFound!=='boolean')return bad();
 if(b.citationFound&&!b.mentionFound)return bad();
 const evidence=approvedEvidence(b.evidenceUrl,engine);
 const citation=b.citationFound?officialCitation(b.citationUrl):null;
 const date=new Date(b.observedAt);
 if(!evidence||(b.citationFound&&!citation)||(!b.citationFound&&b.citationUrl)||!Number.isFinite(date.getTime())||date.getTime()>Date.now()+300000||date.getTime()<Date.parse('2025-01-01'))return bad();
 const saved=await db.from('geo_visibility_observations').insert({topic,query_text:query,engine,market,mention_found:b.mentionFound,citation_found:b.citationFound,citation_url:citation,evidence_url:evidence,observed_at:date.toISOString(),source:'manual_owner'}).select('id').single();
 if(saved.error){if(saved.error.code==='23505')return Response.json({error:'duplicate_observation'},{status:409,headers:privateHeaders});throw Error('seo_workflow_save_failed');}
 return Response.json({status:'saved',id:saved.data.id},{headers:privateHeaders});
}catch(e){if(e instanceof SyntaxError)return bad();return seoError(e);}}
