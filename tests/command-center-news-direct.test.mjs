import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const code=ts.transpileModule(fs.readFileSync('supabase/functions/news-manual-publish/direct.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const context={exports:{},URL,Response,AbortSignal,Uint8Array};vm.runInNewContext(code,context);
const {DirectPublisher,configuration,missing,sourceUrl,readMedia,linkedinUploadUrl}=context.exports;
const config=configuration(n=>({SUPABASE_URL:'https://test.supabase.co',NEWS_DIRECT_PUBLISH_ENABLED:'true',META_PAGE_ACCESS_TOKEN:'secret-meta',FACEBOOK_PAGE_ID:'123456789',INSTAGRAM_ACCOUNT_ID:'987654321',LINKEDIN_ACCESS_TOKEN:'secret-li',LINKEDIN_ORGANIZATION_ID:'10945024'})[n]);
const job=(platform,kind)=>({platform,kind,description:'A specific engineering technology story with enough context.',hashtags:'#Engineering'});
const mp4=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,1]);
test('native publishing requires independent configured credentials and an explicit enable flag',()=>{
 assert.equal(missing(config,'instagram').length,0);assert.equal(missing(config,'linkedin').length,0);
 const empty=configuration(()=>undefined);assert(missing(empty,'facebook').includes('META_PAGE_ACCESS_TOKEN'));assert(missing({...config,enabled:false},'linkedin').includes('NEWS_DIRECT_PUBLISH_ENABLED'));
 assert(!JSON.stringify(config).includes('windsor'));
});
test('media origin and provider upload destinations reject SSRF and credential redirection',()=>{
 assert.throws(()=>sourceUrl('https://evil.test/file.jpg',config,'asset'));
 assert.throws(()=>sourceUrl('https://test.supabase.co/storage/v1/object/public/blog-media/news-command-center/other/a.jpg',config,'asset'));
 assert.throws(()=>linkedinUploadUrl('https://www.linkedin.com.evil.test/upload'));
 assert.throws(()=>linkedinUploadUrl('https://user:password@www.linkedin.com/upload'));
 assert.equal(linkedinUploadUrl('https://www.linkedin.com/dms-uploads/a'),'https://www.linkedin.com/dms-uploads/a');
});
test('media validation uses real bytes and rejects oversized responses before upload',async()=>{
 await assert.rejects(readMedia(new Response('fake jpg'),'image'),/jpeg/);
 await assert.rejects(readMedia(new Response(mp4,{headers:{'Content-Length':String(100*1024*1024)}}),'video'),/too_large/);
 assert.equal((await readMedia(new Response(mp4),'video')).length,mp4.length);
});
test('Instagram preserves five-image order and publishes the parent only when ready',async()=>{
 const calls=[],states=[];let n=0;
 const p=new DirectPublisher(config,async(url,opts)=>{const body=opts.body?JSON.parse(opts.body):null;calls.push({url,body});if(url.includes('status_code'))return Response.json({status_code:'FINISHED'});if(url.includes('media_publish'))return Response.json({id:'99999999999999'});return Response.json({id:String(11111111111111+(n++))});});
 const urls=['a','b','c','d','e'],j=job('instagram','image'),s=await p.prepare(j,urls,async v=>states.push(v));
 assert.deepEqual(calls.slice(0,5).map(x=>x.body.image_url),urls);
 assert.equal(calls[5].body.children,'11111111111111,11111111111112,11111111111113,11111111111114,11111111111115');
 assert.equal(await p.ready(j,s),true);assert.equal(await p.publish(j,urls,s),'99999999999999');
 assert.equal(calls.at(-1).body.creation_id,s.container_id);assert.equal(states[0].phase,'waiting-media');
});
test('Instagram videos use a Reel container and stay pending while processing',async()=>{
 const bodies=[];const p=new DirectPublisher(config,async(_url,opts)=>{if(opts.body){bodies.push(JSON.parse(opts.body));return Response.json({id:'12345678912345'});}return Response.json({status_code:'IN_PROGRESS'});});
 const j=job('instagram','video'),s=await p.prepare(j,['https://media.test/v.mp4'],async()=>{});
 assert.equal(bodies[0].media_type,'REELS');assert.equal(await p.ready(j,s),false);assert.equal(bodies.length,1);
});
test('Facebook retains collage and stages Reel upload before final publication',async()=>{
 const calls=[],states=[],id='12345678912345',url='https://media.test/movie.mp4';
 const p=new DirectPublisher(config,async(u,opts)=>{const body=opts.body?JSON.parse(opts.body):null;calls.push({url:u,body,headers:opts.headers});
 if(u.endsWith('/photos'))return Response.json({post_id:'123456789_12345678912345'});
 if(body?.upload_phase==='start')return Response.json({video_id:id,upload_url:'https://rupload.facebook.com/video-upload/v25.0/'+id});
 return Response.json({success:true});});
 assert.equal(await p.publish(job('facebook','image'),['https://media.test/collage.jpg'],{}),'123456789_12345678912345');
 const j=job('facebook','video'),s=await p.prepare(j,[url],async v=>states.push(v));
 assert.equal(states[0].container_id,id);assert.equal(states[0].phase,'preparing');assert.equal(s.phase,'waiting-media');
 assert.equal(await p.publish(j,[url],s),id);
 assert(calls[0].url.endsWith('/photos'));assert(calls[0].body.caption.includes('#Engineering'));
 assert(calls[1].url.endsWith('/video_reels'));assert.equal(calls[1].body.upload_phase,'start');
 assert.equal(calls[2].headers.file_url,url);assert.equal(calls[2].headers.Authorization,'OAuth secret-meta');
 assert.equal(calls[3].body.upload_phase,'finish');assert.equal(calls[3].body.video_id,id);assert.equal(calls[3].body.video_state,'PUBLISHED');
});
test('Facebook rejects foreign upload URLs before transmitting credentials',async()=>{
 let calls=0;const p=new DirectPublisher(config,async()=>{calls++;return Response.json({video_id:'123',upload_url:'https://evil.test/123'});});
 await assert.rejects(p.prepare(job('facebook','video'),['https://media.test/v.mp4'],async()=>{}),/invalid_upload_url/);assert.equal(calls,1);
});
test('LinkedIn video uploads exact ordered byte ranges, saves ETags, finalizes and creates a media post',async()=>{
 const calls=[],uploaded=[],states=[];
 const p=new DirectPublisher(config,async(url,opts={})=>{
  calls.push({url,body:typeof opts.body==='string'?JSON.parse(opts.body):opts.body});
  if(url==='https://media.test/v.mp4'){
   const match=/^bytes=(\d+)-(\d+)$/.exec(opts.headers.Range);
   assert(match);const start=Number(match[1]),end=Number(match[2]);
   return new Response(mp4.slice(start,end+1),{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${mp4.length}`}});
  }
  if(url.includes('initializeUpload'))return Response.json({value:{video:'urn:li:video:ABC',uploadToken:'',uploadInstructions:[{firstByte:0,lastByte:7,uploadUrl:'https://www.linkedin.com/part/1'},{firstByte:8,lastByte:15,uploadUrl:'https://www.linkedin.com/part/2'}]}});
  if(url.includes('/part/')){uploaded.push([...opts.body]);return new Response(null,{headers:{etag:'"part-'+uploaded.length+'"'}});}
  if(url.includes('finalizeUpload'))return new Response(null,{status:200});
  if(url.endsWith('/posts'))return new Response(null,{status:201,headers:{'x-restli-id':'urn:li:share:123456789'}});
  return Response.json({status:'AVAILABLE'});
 });
 const j=job('linkedin','video'),s=await p.prepare(j,['https://media.test/v.mp4'],async x=>states.push(x));
 assert.deepEqual(uploaded,[Array.from(mp4.slice(0,8)),Array.from(mp4.slice(8))]);
 assert.deepEqual(calls.find(x=>x.url.includes('finalizeUpload')).body.finalizeUploadRequest.uploadedPartIds,['part-1','part-2']);
 assert.equal(await p.ready(j,s),true);assert.equal(await p.publish(j,[],s),'urn:li:share:123456789');
 const post=calls.at(-1).body;assert.equal(post.author,'urn:li:organization:10945024');assert.equal(post.content.media.id,'urn:li:video:ABC');assert.equal(post.lifecycleState,'PUBLISHED');
 assert.equal(states.at(-1).phase,'waiting-media');assert(!JSON.stringify(states).includes('secret'));
});
test('HTTP success without a final LinkedIn post ID cannot claim publication',async()=>{
 const p=new DirectPublisher(config,async()=>new Response(null,{status:201}));
 await assert.rejects(p.publish(job('linkedin','image'),[],{media_urn:'urn:li:image:ABC'}),/provider_id/);
});
test('untrusted external permalinks and rejected API permissions never become confirmed links',async()=>{
 const bad=new DirectPublisher(config,async()=>Response.json({permalink:'https://evil.test/p/123'}));assert.equal(await bad.permalink(job('instagram','image'),'123456789'),null);
 const denied=new DirectPublisher(config,async()=>Response.json({error:{code:200,message:'sensitive provider text'}},{status:403}));
 await assert.rejects(denied.publish(job('facebook','image'),['x'],{}),e=>e.message==='publish_permission_denied');
});

test('video preflight rejects ignored ranges and invalid content ranges',async()=>{
 const ignored=new DirectPublisher(config,async()=>new Response(mp4));
 await assert.rejects(ignored.videoSize('https://media.test/v.mp4'),/media_range_invalid/);
 const wrong=new DirectPublisher(config,async()=>new Response(mp4.slice(0,12),{status:206,headers:{'Content-Range':'bytes 1-12/16'}}));
 await assert.rejects(wrong.videoSize('https://media.test/v.mp4'),/media_range_invalid/);
});
