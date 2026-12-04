import {timingSafeEqual} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {privateHeaders} from '@/lib/seo/server';
import targets from '@/scripts/seo/competitors.json';
function context(request:Request){
 const secret=process.env.DATAFORSEO_REPORT_SECRET,root=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const a=Buffer.from(request.headers.get('authorization')||''),b=Buffer.from('Bearer '+(secret||''));
 if(!secret||secret.length<32||!root||!key||a.length!==b.length||!timingSafeEqual(a,b))return null;
 return createClient(root,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function validate(m:any){
 if(m?.source!=='DataForSEO Labs'||!Number.isFinite(Date.parse(m.generated_at))||!['completed','partial'].includes(m.status)||!Array.isArray(m.rows)||m.rows.length>22)throw Error('invalid');
 const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 const seen=new Set<string>();
 const rows=m.rows.map((r:any)=>{
  const target=targets.find(t=>t.url===r?.url),id=r?.url+'|'+r?.country;
  if(!target||!['CA','US'].includes(r.country)||seen.has(id)||!['ready','domain_scope_mismatch','provider_error','not_requested'].includes(r.status))throw Error('invalid');
  seen.add(id);
  return {url:target.url,country:r.country,status:r.status,organicKeywords:num(r.organicKeywords),organicTraffic:num(r.organicTraffic),cost:num(r.cost),keywords:(Array.isArray(r.keywords)?r.keywords:[]).slice(0,100).flatMap((k:any)=>typeof k?.keyword==='string'?[{keyword:k.keyword.slice(0,240),position:num(k.position),volume:num(k.volume)}]:[])};
 });
 return {source:'DataForSEO Labs',generated_at:new Date(m.generated_at).toISOString(),status:m.status,rows};
}
export async function HEAD(request:Request){
 const db=context(request);if(!db)return new Response(null,{status:401,headers:privateHeaders});
 const {error}=await db.from('competitor_market_reports').select('generated_at').limit(1);
 return new Response(null,{status:error?503:204,headers:privateHeaders});
}
export async function POST(request:Request){
 const db=context(request);if(!db)return new Response(null,{status:401,headers:privateHeaders});
 try{
  const raw=await request.text();if(raw.length>400000)throw Error('invalid');
  const payload=validate(JSON.parse(raw));
  const {error}=await db.from('competitor_market_reports').upsert({generated_at:payload.generated_at,payload},{onConflict:'generated_at',ignoreDuplicates:true});
  return Response.json({stored:!error},{status:error?503:200,headers:privateHeaders});
 }catch{return Response.json({stored:false},{status:400,headers:privateHeaders});}
}
