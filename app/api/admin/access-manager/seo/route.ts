import {seoContext,seoError,privateHeaders,latestLighthouse,runLighthouse} from '@/lib/seo/server';
export const maxDuration=120;
export async function GET(request:Request){try{
 const {db,root,key}=await seoContext(request);
 const [reports,audits,health]=await Promise.all([
  db.from('seo_weekly_reports').select('*').order('period_start',{ascending:false}).limit(12),
  db.from('seo_lighthouse_reports').select('*').order('generated_at',{ascending:false}).limit(12),
  fetch(root+'/functions/v1/seo-weekly-report',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({health:true}),cache:'no-store',signal:AbortSignal.timeout(15000)})
 ]);
 if(reports.error||audits.error||!health.ok)throw Error('seo_reports_unavailable');
 const status=await health.json();return Response.json({reports:reports.data,audits:audits.data,connections:status.connections},{headers:privateHeaders});
}catch(e){return seoError(e);}}
export async function POST(request:Request){try{
 const {db,root,key}=await seoContext(request,true),b=await request.json();
 if(b.action==='run-audit'){
  // Avoid launching multiple costly audits from double clicks or repeated task wake-ups.
  const claim=await db.rpc('seo_claim_audit');if(claim.error)throw Error('seo_audit_claim_failed');
  if(!claim.data)return Response.json({status:'recent_audit_available'},{headers:privateHeaders});
  try{await runLighthouse();}catch(e){if(e instanceof Error&&e.message==='seo_github_access_required')return Response.json({status:'manual_audit_required'},{headers:privateHeaders});throw e;}
  return Response.json({status:'audit_started'},{headers:privateHeaders});
 }
 if(b.action==='sync-audit'){
  const audit=await latestLighthouse();if(!audit)return Response.json({status:'audit_not_ready'},{headers:privateHeaders});
  const saved=await db.from('seo_lighthouse_reports').upsert({run_id:audit.run_id,generated_at:audit.payload.generated_at,payload:audit.payload},{onConflict:'run_id'});if(saved.error)throw Error('seo_audit_save_failed');
  return Response.json({status:'audit_saved',run_id:audit.run_id},{headers:privateHeaders});
 }
 if(b.action!=='refresh')throw Error('seo_invalid_action');
 const r=await fetch(root+'/functions/v1/seo-weekly-report',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(110000)});
 const result=await r.json();return Response.json(result,{status:r.status,headers:privateHeaders});
}catch(e){return seoError(e);}}
