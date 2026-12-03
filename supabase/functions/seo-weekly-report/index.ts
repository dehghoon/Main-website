import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {Collector,configuration,connectionStatus,periods,recommendations} from './collector.ts';
const root=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(root,key,{auth:{persistSession:false}}),config=configuration(n=>Deno.env.get(n));
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return Response.json({error:'POST_only'},{status:405});
 const authorization=req.headers.get('authorization')||'';
 if(authorization!==`Bearer ${key}`){try{
  const claims=JSON.parse(atob(authorization.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  if(!authorization.startsWith('Bearer ')||claims.role!=='service_role')throw Error();
  const r=await fetch(root+'/rest/v1/seo_weekly_reports?select=period_start&limit=0',{method:'HEAD',headers:{apikey:key,Authorization:authorization},signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();
 }catch{return Response.json({error:'forbidden'},{status:403});}}
 const b=await req.json().catch(()=>({}));if(b.health===true)return Response.json({connections:connectionStatus(config)});
 const period=periods(),claim=await db.rpc('seo_claim_report',{start_date:period.start,end_date:period.end});
 if(claim.error)return Response.json({error:'report_database_unavailable'},{status:503});
 if(!claim.data)return Response.json({status:'already_running_or_recent'});
 try{
  const collector=new Collector(config);const [google,technical]=await Promise.all([collector.google(),collector.technical()]);
  const sources={...google,technical},status=Object.values(sources).every(s=>s.status==='ready')?'complete':'partial';
  const report={period_start:period.start,period_end:period.end,status,sources,recommendations:recommendations(sources),generated_at:new Date().toISOString(),updated_at:new Date().toISOString()};
  const saved=await db.from('seo_weekly_reports').update(report).eq('period_start',period.start);if(saved.error)throw Error();
  return Response.json({status,period_start:period.start});
 }catch{await db.from('seo_weekly_reports').update({status:'failed',updated_at:new Date().toISOString()}).eq('period_start',period.start);return Response.json({error:'report_collection_failed'},{status:503});}
});
