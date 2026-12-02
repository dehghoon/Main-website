import {assetId,newsOwner,newsHeaders,newsError} from '@/lib/news/server';
import {platforms,validateCopy,externalPublicationUrl} from '@/lib/news/policy';
import type {Platform} from '@/lib/news/policy';
export const maxDuration=300;
export async function POST(request:Request){
 try{
 const {db,root,key}=await newsOwner(request),b=await request.json(),id=assetId(b.assetId);
 const platform=b.platform as Platform,kind=b.kind;
 if(!platforms.includes(platform)||!['image','video'].includes(kind)||platform==='youtube'&&kind!=='video')throw Error('invalid_destination');
 if(platform==='youtube')throw Error('youtube_account_not_verified');
 const {data:asset}=await db.from('ai_news_social_assets').select('*').eq('id',id).single();if(!asset)throw Error('invalid_asset');
 const {data:existing,error:lookup}=await db.from('news_manual_dispatches').select('*').eq('asset_id',id).eq('platform',platform).eq('kind',kind).maybeSingle();if(lookup)throw Error('draft_unavailable');
 if(b.action==='verify'){
  if(!existing||!['submitted','unknown','published'].includes(existing.status)||!externalPublicationUrl(platform,b.url))throw Error('invalid_publication_url');
  const {error}=await db.rpc('news_confirm_publication',{dispatch_id:existing.id,post_url:b.url});if(error)throw Error('publication_reconciliation_failed');
  return Response.json({ok:true},{headers:newsHeaders});
 }
 if(!['save','publish'].includes(b.action))throw Error('invalid_action');
 if(existing&&existing.status!=='draft')throw Error('publish_already_claimed');
 const description=String(b.description||'').trim(),hashtags=String(b.hashtags||'').trim();validateCopy(platform,description,hashtags);
 // Older image publications belong to the same story: never create a second one.
 if(kind==='image'){
 const {data:old}=await db.from('ai_news_social_publications').select('status').eq('asset_id',id).eq('platform',platform).maybeSingle();
 if(old&&['published','processing'].includes(old.status))throw Error('existing_publication_requires_reconciliation');
 }
 const {data:job,error:save}=existing?await db.from('news_manual_dispatches').update({description,hashtags,updated_at:new Date().toISOString()}).eq('id',existing.id).eq('status','draft').select().maybeSingle():await db.from('news_manual_dispatches').insert({asset_id:id,platform,kind,description,hashtags}).select().single();
 if(save||!job)throw Error('draft_save_failed');
 if(b.action==='save')return Response.json({job},{headers:newsHeaders});
 if(b.approved!==true)throw Error('publish_approval_required');
 const response=await fetch(root+'/functions/v1/news-manual-publish',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({id:job.id}),signal:AbortSignal.timeout(240000)});
 const result=await response.json();if(!response.ok)return Response.json({error:result.error||'publish_unavailable'},{status:409,headers:newsHeaders});
 return Response.json(result,{headers:newsHeaders});
 }catch(error){return newsError(error);}
}
