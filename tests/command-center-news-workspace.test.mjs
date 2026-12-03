import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {zipSync,unzipSync} from 'fflate';
import ts from 'typescript';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compiled=ts.transpileModule(read('lib/news/policy.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{},URL};vm.runInNewContext(compiled,ctx);const policy=ctx.exports;
test('news captions preserve readable line breaks, deduplicate hashtags and enforce each network limit',()=>{
 assert.equal(policy.captionParts('line one\\nline two','#BIM #BIM #مهندسی'),'line one\nline two\n\n#BIM #مهندسی');
 assert.throws(()=>policy.validateCopy('instagram','x'.repeat(2200),'#BIM'));
 assert.equal(policy.validateCopy('linkedin','x'.repeat(2200),'#BIM').length,2206);
});
test('media and publication URLs reject foreign origins, credentials and profile URLs',()=>{
 const root='https://example.supabase.co';
 assert.equal(policy.publicNewsMedia(root+'/storage/v1/object/public/blog-media/news-command-center/id/a.jpg',root),true);
 assert.equal(policy.publicNewsMedia('https://evil.test/storage/v1/object/public/blog-media/news-command-center/a',root),false);
 for(const url of ['https://www.instagram.com/linkoteq','https://instagram.com.evil.test/p/123','https://user@instagram.com/p/123'])assert.equal(policy.externalPublicationUrl('instagram',url),false);
 assert.equal(policy.externalPublicationUrl('instagram','https://www.instagram.com/reel/ABC123/'),true);
 assert.equal(policy.externalPublicationUrl('linkedin','https://www.linkedin.com/feed/update/urn:li:activity:123456789/'),true);
});
test('JPEG dimensions come from bytes; fake extensions and invalid video headers fail',()=>{
 assert.throws(()=>policy.jpegDimensions(new Uint8Array([1,2,3,4])));
 const bytes=new Uint8Array([255,216,255,192,0,11,8,4,176,4,176,1,1,17,0,255,217]);
 assert.equal(policy.jpegDimensions(bytes).width,1200);
 assert.equal(policy.videoSignature(new Uint8Array(20)),false);
});
test('manual publication cannot retry an uncertain send and never accepts request-supplied destinations',()=>{
 const edge=read('supabase/functions/news-manual-publish/index.ts');
 assert.match(edge,/authorization!==`Bearer \$\{key\}`/);assert.match(edge,/method:'HEAD'/);
 assert.match(edge,/job.status!=='draft'/);
 assert.match(edge,/eq\('updated_at',job.updated_at\)/);assert.match(edge,/provider_state->>phase/);
 assert.match(edge,/status:'unknown'/);
 assert.doesNotMatch(edge,/b\.account|b\.connector|console\.log/);
 const route=read('app/api/admin/access-manager/news/workspace/route.ts');assert.match(route,/b.approved!==true/);assert.match(route,/newsOwner\(request\)/);
});
test('website reconciliation keeps original publication date, slug and image/video links independently',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table ai_news_social_assets(id uuid primary key,slug text,title text,subtitle text,source_url text,image_url text,creative_brief jsonb);
 create table ai_news_website_feed(asset_id uuid primary key,slug text,title text,summary text,source_url text,image_url text,image_alt text,social_links jsonb,video_links jsonb,published_at timestamptz);
 insert into ai_news_social_assets values('00000000-0000-4000-8000-000000000001','original','Original title','Original summary','https://example.com/news',null,'{}');`);
 await db.exec(read('supabase/migrations/20261202061733_news_command_center.sql'));
 await db.exec(read('supabase/migrations/20261202195505_news_direct_publisher_state.sql'));
 await db.exec(`insert into news_workspace_media(asset_id,kind,slot,storage_path,public_url,filename,status) values('00000000-0000-4000-8000-000000000001','image',5,'a','https://example.com/a.jpg','a.jpg','ready');
 insert into news_manual_dispatches(id,asset_id,platform,kind,status,external_post_id) values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','instagram','image','submitted','12345678912345'),('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','instagram','video','submitted','12345678912346');
 select news_confirm_publication('00000000-0000-4000-8000-000000000002',null);`);
 const before=(await db.query('select * from ai_news_website_feed')).rows[0];assert.deepEqual(before.social_links,{});
 await db.exec(`select news_confirm_publication('00000000-0000-4000-8000-000000000002','https://instagram.com/p/IMAGE');select news_confirm_publication('00000000-0000-4000-8000-000000000003','https://instagram.com/reel/VIDEO');`);
 const after=(await db.query('select * from ai_news_website_feed')).rows[0];assert.equal(after.slug,before.slug);assert.equal(after.published_at.getTime(),before.published_at.getTime());assert.equal(after.social_links.instagram,'https://instagram.com/p/IMAGE');assert.equal(after.video_links.instagram,'https://instagram.com/reel/VIDEO');
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from news_manual_dispatches'),/permission denied/);await assert.rejects(db.query(`select news_confirm_publication('00000000-0000-4000-8000-000000000002',null)`),/permission denied/);await db.close();
});
function publisherHarness({uncertain=false,serviceVerification=false,processing=false,windsorEnabled=false,permissionDenied=false,missingToken=false}={}){
 const root='https://example.supabase.co',job={id:'00000000-0000-4000-8000-000000000001',asset_id:'asset',platform:'instagram',kind:'image',status:'draft',description:'An engineering news description with enough detail for publishing.',hashtags:'#BIM',updated_at:'v1'};
 const tables={news_manual_dispatches:[job],news_workspace_media:[0,1,2,3,4,5].map(slot=>({slot,kind:'image',status:'ready',asset_id:'asset',public_url:root+'/storage/v1/object/public/blog-media/news-command-center/asset/'+slot+'.jpg'})),ai_news_social_publications:[]};
 let handler,sends=0,windsorSends=0;
 const db={rpc:async()=>({error:null}),from(table){let patch=null;const filters=[];const q={select(){return q;},order(){return q;},eq(k,v){filters.push(r=>(k==='provider_state->>phase'?r.provider_state?.phase:r[k])===v);return q;},in(k,v){filters.push(r=>v.includes(r[k]));return q;},update(p){patch=p;return q;},run(single){const matches=tables[table].filter(r=>filters.every(fn=>fn(r)));if(patch)matches.forEach(r=>Object.assign(r,patch));const result=structuredClone(matches);return {data:single?result[0]||null:result,error:null};},maybeSingle(){return Promise.resolve(q.run(true));},then(resolve,reject){return Promise.resolve(q.run(false)).then(resolve,reject);}};return q;}};
 const compile=path=>ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const direct={exports:{}};vm.runInNewContext(compile('supabase/functions/news-manual-publish/direct.ts'),{exports:direct.exports,URL,Response,AbortSignal,Uint8Array,fetch:(...args)=>mockFetch(...args)});
 let container=0,checks=0;
 const mockFetch=async(url,options)=>{
  if(options?.method==='HEAD')return new Response(null,{status:serviceVerification?200:401});
  if(String(url).includes('connectors.windsor.ai')){if(options?.method==='POST'){windsorSends++;return Response.json({media_id:'99999999999999'});}return Response.json([{id:'create_carousel_post'}]);}
  if(String(url).includes('/storage/'))return new Response(new Uint8Array([255,216,255,192,0,11,8,4,176,4,176,1,1,17,0,255,217]));
  if(String(url).includes('/media_publish')){sends++;if(permissionDenied)return Response.json({error:{code:190}},{status:400});if(uncertain)throw Error('timeout');return Response.json({id:'12345678912345'});}
  if(String(url).includes('status_code'))return Response.json({status_code:processing&&checks++===0?'IN_PROGRESS':'FINISHED'});
  if(String(url).includes('permalink'))return Response.json({permalink:'https://www.instagram.com/p/ABC123/'});
  return Response.json({id:String(12345678900000+(++container))});
 };
 const windsor={exports:{}};vm.runInNewContext(compile('supabase/functions/news-manual-publish/windsor.ts'),{exports:windsor.exports,require:()=>direct.exports,URL,Response,AbortSignal,Set,fetch:mockFetch});
 vm.runInNewContext(compile('supabase/functions/news-manual-publish/index.ts'),{exports:{},require:n=>n.includes('supabase-js')?{createClient:()=>db}:n==='./direct.ts'?direct.exports:n==='./windsor.ts'?windsor.exports:{},Deno:{env:{get:n=>({SUPABASE_URL:root,SUPABASE_SERVICE_ROLE_KEY:'test-service',NEWS_DIRECT_PUBLISH_ENABLED:'true',WINDSOR_API_KEY:windsorEnabled?'test-windsor':'',META_PAGE_ACCESS_TOKEN:missingToken?'':'test-meta',FACEBOOK_PAGE_ID:'1469341496252250',INSTAGRAM_ACCOUNT_ID:'17841466780429234'})[n]},serve:fn=>{handler=fn;}},Response,URL,AbortSignal,atob,fetch:mockFetch});
 return {job,get windsorSends(){return windsorSends;},get sends(){return sends;},call:(authorized=true,extra={})=>handler(new Request('https://example.test',{method:'POST',headers:{authorization:typeof authorized==='string'?authorized:authorized?'Bearer test-service':'Bearer forged','content-type':'application/json'},body:JSON.stringify({id:'00000000-0000-4000-8000-000000000001',...extra})}))};
}
test('publisher rejects forged credentials and concurrent clicks send exactly one real provider request',async()=>{
 const h=publisherHarness();assert.equal((await h.call(false)).status,403);assert.equal(h.sends,0);
 const responses=await Promise.all([h.call(),h.call()]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal(h.sends,1);assert.equal(h.job.status,'submitted');
 assert.equal((await h.call()).status,409);assert.equal(h.sends,1);
});
test('ambiguous provider timeout stays unknown and a later click cannot resend',async()=>{
 const h=publisherHarness({uncertain:true});assert.equal((await h.call()).status,200);assert.equal(h.job.status,'unknown');assert.equal((await h.call()).status,409);assert.equal(h.sends,1);
});

test('alternate service credentials require successful server verification, not a decoded role alone',async()=>{
 const token='Bearer header.'+btoa(JSON.stringify({role:'service_role'}))+'.signature';
 const denied=publisherHarness();assert.equal((await denied.call(token)).status,403);assert.equal(denied.sends,0);
 const verified=publisherHarness({serviceVerification:true});assert.equal((await verified.call(token)).status,200);assert.equal(verified.sends,1);
});

test('ZIP uploader accepts exactly five ordered 1200px slides and one 1600x1200 collage',()=>{
 const zipCode=ts.transpileModule(read('lib/news/zip.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const zipModule={exports:{}};
 vm.runInNewContext(zipCode,{exports:zipModule.exports,require:name=>name==='fflate'?{unzipSync}:policy,Uint8Array});
 const parser=zipModule.exports.parseNewsImageZip;
 const jpeg=(w,h,tag)=>new Uint8Array([255,216,255,192,0,11,8,h>>8,h&255,w>>8,w&255,1,1,17,0,tag,255,217]);
 const entries={};
 for(let i=5;i>=1;i--)entries['public/marketing/Dec02-ArchitAI/slide-0'+i+'.jpg']=jpeg(1200,1200,i);
 entries['public/marketing/Dec02-ArchitAI/collage-final.jpg']=jpeg(1600,1200,9);
 const images=parser(zipSync(entries));
 assert.equal(images.length,6);
 assert.deepEqual(Array.from(images,x=>x.at(-3)),[1,2,3,4,5,9]);
 delete entries['public/marketing/Dec02-ArchitAI/slide-05.jpg'];
 assert.throws(()=>parser(zipSync(entries)),/zip_requires_six_jpegs/);
 entries['public/marketing/Dec02-ArchitAI/slide-05.jpg']=jpeg(800,800,5);
 assert.throws(()=>parser(zipSync(entries)),/zip_image_dimensions_invalid/);
});
test('news workspace uses one ZIP image picker and keeps the separate video picker',()=>{
 const page=read('app/admin/access-manager/NewsWorkspace.tsx');
 assert.match(page,/accept="\.zip,application\/zip,application\/x-zip-compressed"/);
 assert.match(page,/newsImagesFromZip\(file\)/);
 assert.doesNotMatch(page,/type="file" accept="image\/jpeg"/);
 assert.match(page,/aria-label="بارگذاری ویدیو"/);
});

test('prepared media resumes the same approved container once under concurrent checks',async()=>{
 const h=publisherHarness({processing:true});
 const first=await h.call();assert.equal((await first.json()).status,'processing');assert.equal(h.sends,0);assert.equal(h.job.provider_state.phase,'waiting-media');
 const checks=await Promise.all([h.call(true,{reconcile:true}),h.call(true,{reconcile:true})]);
 assert.deepEqual(checks.map(r=>r.status).sort(),[200,409]);assert.equal(h.sends,1);
 assert.equal((await h.call()).status,409);assert.equal(h.sends,1);
});

test('explicit auth rejection falls back once under concurrent clicks and saves the provider receipt',async()=>{
 const h=publisherHarness({windsorEnabled:true,permissionDenied:true});
 const results=await Promise.all([h.call(),h.call()]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.equal(h.sends,1);assert.equal(h.windsorSends,1);assert.equal(h.job.provider_state.provider,'windsor');assert.equal(h.job.external_post_id,'99999999999999');
 assert.equal((await h.call()).status,409);assert.equal(h.windsorSends,1);
});
test('configured Windsor handles missing native token but never follows an ambiguous native timeout',async()=>{
 const missing=publisherHarness({windsorEnabled:true,missingToken:true});await missing.call();assert.equal(missing.sends,0);assert.equal(missing.windsorSends,1);
 const timed=publisherHarness({windsorEnabled:true,uncertain:true});await timed.call();assert.equal(timed.job.status,'unknown');assert.equal(timed.windsorSends,0);
});
