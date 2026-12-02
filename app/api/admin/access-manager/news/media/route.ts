import { NextResponse } from 'next/server';
import {randomUUID} from 'node:crypto';
import {assetId,newsOwner,newsHeaders,commitNewsFiles,newsError} from '@/lib/news/server';
import {jpegDimensions,videoSignature} from '@/lib/news/policy';
export const runtime='nodejs';
export const maxDuration=300;
export async function POST(request:Request){
 try{
 const {db,root}=await newsOwner(request);const b=await request.json();const id=assetId(b.assetId);
 const {data:asset}=await db.from('ai_news_social_assets').select('id').eq('id',id).maybeSingle();if(!asset)throw Error('invalid_asset');
 if(b.action==='prepare'){
  const kind=b.kind,slot=Number(b.slot),limit=(kind==='image'?8:80)*1024*1024;
  if(!['image','video'].includes(kind)||!Number.isInteger(slot)||slot<0||slot>(kind==='image'?5:0)||!Number.isSafeInteger(b.size)||b.size<1||b.size>limit)throw Error('invalid_media_size_or_slot');
  if(kind==='image'&&b.type!=='image/jpeg'||kind==='video'&&b.type!=='video/mp4')throw Error('jpeg_or_mp4_required');
  const mediaId=randomUUID(),path=`news-command-center/${id}/${mediaId}.${kind==='image'?'jpg':'mp4'}`;
  const publicUrl=`${root}/storage/v1/object/public/blog-media/${path}`;
  const {data:signed,error}=await db.storage.from('blog-media').createSignedUploadUrl(path,{upsert:false});if(error||!signed)throw Error('upload_prepare_failed');
  const {error:save}=await db.from('news_workspace_media').insert({id:mediaId,asset_id:id,kind,slot,storage_path:path,public_url:publicUrl,filename:String(b.filename||'media').slice(0,180),byte_size:b.size});if(save)throw Error('upload_prepare_failed');
  return NextResponse.json({mediaId,uploadUrl:signed.signedUrl},{headers:newsHeaders});
 }
 if(b.action!=='finalize')throw Error('invalid_action');
 const {data:media,error}=await db.from('news_workspace_media').select('*').eq('id',assetId(b.mediaId)).eq('asset_id',id).single();if(error||!media)throw Error('invalid_media');
 if(media.status==='ready'&&media.github_commit)return NextResponse.json({media},{headers:newsHeaders});
 const res=await fetch(media.public_url,{cache:'no-store',signal:AbortSignal.timeout(90000)});if(!res.ok||!res.body)throw Error('uploaded_file_unavailable');
 const limit=(media.kind==='image'?8:80)*1024*1024;
 const reader=res.body.getReader(),chunks:Uint8Array[]=[];let length=0;
 while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>limit){await reader.cancel();throw Error('invalid_media_size_or_slot');}chunks.push(value);}
 const bytes=Buffer.concat(chunks);if(length!==Number(media.byte_size))throw Error('upload_size_mismatch');
 if(media.kind==='image'){const d=jpegDimensions(bytes);if(d.width!==(media.slot===5?1600:1200)||d.height!==1200)throw Error('image_requires_1200_square_or_1600_collage');}
 else if(!videoSignature(bytes))throw Error('real_mp4_required');
 const githubPath=`public/marketing/news/${id}/${media.id}.${media.kind==='image'?'jpg':'mp4'}`;
 // Public delivery can work independently while a GitHub credential is repaired.
 const {error:validated}=await db.from('news_workspace_media').update({status:'ready'}).eq('id',media.id);
 if(validated)throw Error('upload_validation_save_failed');
 const sha=await commitNewsFiles([{path:githubPath,content:bytes.toString('base64')}]);
 const {data:saved,error:save}=await db.from('news_workspace_media').update({status:'ready',github_path:githubPath,github_commit:sha}).eq('id',media.id).select().single();if(save)throw Error('github_saved_finalize_again');
 return NextResponse.json({media:saved},{headers:newsHeaders});
 }catch(error){return newsError(error);}
}
