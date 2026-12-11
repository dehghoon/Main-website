import {seoContext,seoError,privateHeaders,latestLighthouse,runLighthouse} from '@/lib/seo/server';
import {seoPath,publicSocialUrl,seoChoice,shortText} from '@/lib/seo/workflows';
export const maxDuration=120;
export async function GET(request:Request){try{
 const {db,root,key}=await seoContext(request);
 const [reports,audits,health,reviews,links,tasks,articles,news,blogSocial,newsSocial]=await Promise.all([
  db.from('seo_weekly_reports').select('*').order('period_start',{ascending:false}).limit(12),
  db.from('seo_lighthouse_reports').select('*').order('generated_at',{ascending:false}).limit(12),
  fetch(root+'/functions/v1/seo-weekly-report',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({health:true}),cache:'no-store',signal:AbortSignal.timeout(15000)}),
  db.from('seo_page_reviews').select('*').order('updated_at',{ascending:false}).limit(500),
  db.from('seo_social_links').select('*').order('updated_at',{ascending:false}).limit(250),
  db.from('seo_action_items').select('*').order('updated_at',{ascending:false}).limit(250),
  db.from('blog_posts').select('id,slug,title,status').eq('status','published').limit(150),
  db.from('ai_news_website_feed').select('asset_id,slug,title').limit(150),
  db.from('blog_social_publications').select('post_id,platform,status,external_post_id,published_at').order('created_at',{ascending:false}).limit(120),
  db.from('ai_news_social_publications').select('asset_id,platform,status,external_post_url,published_at').order('created_at',{ascending:false}).limit(120)
 ]);
 if(reports.error||audits.error||!health.ok)throw Error('seo_reports_unavailable');
 const status=await health.json();
 const articleById=new Map((articles.data||[]).map((a:any)=>[a.id,a]));
 const newsById=new Map((news.data||[]).map((n:any)=>[n.asset_id,n]));
 const socialCandidates:any[]=[];
 for(const row of blogSocial.data||[]){const article:any=articleById.get(row.post_id);if(!article?.slug)continue;
  socialCandidates.push({sourceKind:'blog',sourceRef:row.post_id,websitePath:'/blog/'+article.slug,title:article.title,platform:row.platform,status:row.status,permalink:null,publishedAt:row.published_at,hasExternalId:!!row.external_post_id});
 }
 for(const row of newsSocial.data||[]){const item:any=newsById.get(row.asset_id);if(!item?.slug)continue;
  socialCandidates.push({sourceKind:'news',sourceRef:item.slug,websitePath:'/news',anchor:item.slug,title:item.title,platform:row.platform,status:row.status,permalink:publicSocialUrl(row.external_post_url,row.platform),publishedAt:row.published_at,hasExternalId:false});
 }
 return Response.json({reports:reports.data,audits:audits.data,connections:status.connections,
  pageReviews:reviews.data||[],socialLinks:links.data||[],actionItems:tasks.data||[],
  articles:articles.data?.map((a:any)=>({slug:a.slug,title:a.title}))||[],
  newsItems:news.data?.map((n:any)=>({slug:n.slug,title:n.title}))||[],
  socialCandidates,workflowAvailable:!(reviews.error||links.error||tasks.error),
  sourceAvailability:{articles:!articles.error,news:!news.error,blogSocial:!blogSocial.error,newsSocial:!newsSocial.error}
 },{headers:privateHeaders});
}catch(e){return seoError(e);}}
export async function POST(request:Request){try{
 const b=await request.json().catch(()=>({}));
 const action=typeof b.action==='string'?b.action:'';
 const editorial=new Set(['save-page-review','create-seo-task','update-seo-task','create-social-link','update-social-link']).has(action);
 const {db,root,key}=await seoContext(request,!editorial);
 const bad=()=>Response.json({error:'seo_invalid_input'},{status:400,headers:privateHeaders});
 if(action==='save-page-review'){
  const path=seoPath(b.websitePath),assigned=seoChoice(b.assignedTo,['GPT8','GPT4'] as const),review=seoChoice(b.reviewStatus,['pending','in_review','needs_changes','approved','not_applicable'] as const);
  const query=shortText(b.primaryQuery,180),notes=shortText(b.reviewerNotes,3000);
  if(!path||!assigned||!review||query===null||notes===null)return bad();
  const saved=await db.from('seo_page_reviews').upsert({website_path:path,assigned_to:assigned,review_status:review,primary_query:query||null,reviewer_notes:notes,reviewed_at:review==='approved'?new Date().toISOString():null,updated_at:new Date().toISOString()},{onConflict:'website_path'});
  if(saved.error)throw Error('seo_workflow_save_failed');
  return Response.json({status:'saved'},{headers:privateHeaders});
 }
 if(action==='create-seo-task'){
  const path=seoPath(b.websitePath),assigned=seoChoice(b.assignedTo,['GPT8','GPT4'] as const),priority=seoChoice(b.priority,['low','medium','high'] as const),source=seoChoice(b.source,['manual','technical','search_console','social','content'] as const),title=shortText(b.title,180),details=shortText(b.details,3000);
  if(!path||!assigned||!priority||!source||!title||title.length<3||details===null)return bad();
  const saved=await db.from('seo_action_items').insert({website_path:path,assigned_to:assigned,priority,source,title,details,status:'open'});
  if(saved.error)throw Error('seo_workflow_save_failed');
  return Response.json({status:'saved'},{headers:privateHeaders});
 }
 if(action==='update-seo-task'){
  const status=seoChoice(b.status,['open','in_progress','in_review','done','blocked'] as const);
  if(typeof b.id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.id)||!status)return bad();
  const saved=await db.from('seo_action_items').update({status,updated_at:new Date().toISOString()}).eq('id',b.id);
  if(saved.error)throw Error('seo_workflow_save_failed');
  return Response.json({status:'saved'},{headers:privateHeaders});
 }
 if(action==='create-social-link'){
  const path=seoPath(b.websitePath),platform=seoChoice(b.platform,['linkedin','facebook','instagram','youtube','reddit','x','other'] as const),kind=seoChoice(b.sourceKind,['blog','news','tool','workbook','manual'] as const),ref=shortText(b.sourceRef||'',250);
  const permalink=b.socialUrl?publicSocialUrl(b.socialUrl,platform):null;
  if(!path||!platform||!kind||ref===null||(b.socialUrl&&!permalink))return bad();
  const saved=await db.from('seo_social_links').insert({website_path:path,platform,source_kind:kind,source_ref:ref||null,social_url:permalink,verification_status:'needs_review',website_to_social:'pending',social_to_website:'pending'});
  if(saved.error)throw Error('seo_workflow_save_failed');
  return Response.json({status:'saved'},{headers:privateHeaders});
 }
 if(action==='update-social-link'){
  const verification=seoChoice(b.verificationStatus,['needs_review','verified','rejected'] as const),site=seoChoice(b.websiteToSocial,['pending','verified','missing','not_applicable'] as const),social=seoChoice(b.socialToWebsite,['pending','verified','missing','not_applicable'] as const);
  if(typeof b.id!=='string'||!/^[0-9a-f-]{36}$/i.test(b.id)||!verification||!site||!social)return bad();
  const found=await db.from('seo_social_links').select('platform,social_url').eq('id',b.id).maybeSingle();
  if(found.error||!found.data)throw Error('seo_workflow_save_failed');
  const permalink=typeof b.socialUrl==='string'?(b.socialUrl?publicSocialUrl(b.socialUrl,found.data.platform):null):publicSocialUrl(found.data.social_url,found.data.platform);
  if((b.socialUrl&&!permalink)||(verification==='verified'&&!permalink))return bad();
  const saved=await db.from('seo_social_links').update({social_url:permalink,verification_status:verification,website_to_social:site,social_to_website:social,verified_at:verification==='verified'?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq('id',b.id);
  if(saved.error)throw Error('seo_workflow_save_failed');
  return Response.json({status:'saved'},{headers:privateHeaders});
 }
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
