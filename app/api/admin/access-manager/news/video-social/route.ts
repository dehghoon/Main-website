import {assetId,newsError,newsHeaders,newsOwner} from '@/lib/news/server';
import {credentials,communities,checkCommunity,postReddit,postYoutube,Rejection,connectionStatus} from '@/lib/news/video-networks';
export const maxDuration=300;
const reply=(value:unknown)=>Response.json(value,{headers:newsHeaders});
export async function POST(req:Request){
 try{
  const {db,root}=await newsOwner(req),b=await req.json();
  if(b.action==='connection-status')return reply({youtube:await connectionStatus('youtube'),reddit:await connectionStatus('reddit')});
  const asset=assetId(b.assetId);
  const table=()=>db.from('news_video_destinations');
  if(b.action==='status'){
   const rows=await table().select('destination,status,post_url,detail').eq('asset_id',asset);
   if(rows.error)throw Error('publish_storage_unavailable');
   return reply({rows:rows.data});
  }
  if(b.action==='memberships')return reply({communities:await communities(await credentials('reddit'))});
  if(b.action!=='publish'||b.approved!==true)throw Error('publish_approval_required');
  const name=typeof b.community==='string'?b.community:'';
  if(b.network!=='youtube'&&(b.network!=='reddit'||! /^[A-Za-z0-9_]{2,21}$/.test(name)))throw Error('invalid_destination');
  const youtube=b.network==='youtube',dest=youtube?'youtube':'r/'+name.toLowerCase();
  const auth=await credentials(b.network);
  if(!youtube)await checkCommunity(auth,name);
  const media=await db.from('news_workspace_media').select('id,byte_size').eq('asset_id',asset).eq('kind','video').eq('slot',0).eq('status','ready').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(media.error||!media.data||media.data.byte_size>80*1024*1024)throw Error('media_required_upload_and_finalize');
  const url=root+'/storage/v1/object/public/blog-media/news-command-center/'+asset+'/'+assetId(media.data.id)+'.mp4';
  const title=String(b.title||'').trim(),description=String(b.description||'');
  if(!title||title.length>(youtube?100:300)||description.length>5000)throw Error('invalid_video_copy');
  const claim=await table().insert({asset_id:asset,destination:dest,status:'sending'});
  if(claim.error){
   if(claim.error.code!=='23505')throw Error('publish_storage_unavailable');
   const retry=await table().update({status:'sending',detail:null}).eq('asset_id',asset).eq('destination',dest).eq('status','rejected').select('destination').maybeSingle();
   if(retry.error)throw Error('publish_storage_unavailable');
   if(!retry.data)return reply({status:'already_claimed'});
  }
  let status='submitted',post_url:string|null=null,detail:string|null=null;
  try{post_url=youtube?await postYoutube(auth,title,description,url):await postReddit(auth,name,title,url);}
  catch(e){status=e instanceof Rejection?'rejected':'unknown';detail=e instanceof Rejection?e.message:'receipt_unconfirmed';}
  const saved=await table().update({status,post_url,detail}).eq('asset_id',asset).eq('destination',dest).eq('status','sending');
  if(saved.error)throw Error('publish_result_save_uncertain');
  return reply({status,post_url,detail});
 }catch(e){return newsError(e);}
}
