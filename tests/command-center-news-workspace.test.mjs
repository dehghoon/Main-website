import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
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
 assert.match(edge,/authorization'\)!==`Bearer \$\{key\}`/);
 assert.match(edge,/job.status!=='draft'/);
 assert.match(edge,/eq\('status','draft'\)\.eq\('updated_at',job.updated_at\)/);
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
 await db.exec(`insert into news_workspace_media(asset_id,kind,slot,storage_path,public_url,filename,status) values('00000000-0000-4000-8000-000000000001','image',5,'a','https://example.com/a.jpg','a.jpg','ready');
 insert into news_manual_dispatches(id,asset_id,platform,kind,status,external_post_id) values('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','instagram','image','submitted','12345678912345'),('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','instagram','video','submitted','12345678912346');
 select news_confirm_publication('00000000-0000-4000-8000-000000000002',null);`);
 const before=(await db.query('select * from ai_news_website_feed')).rows[0];assert.deepEqual(before.social_links,{});
 await db.exec(`select news_confirm_publication('00000000-0000-4000-8000-000000000002','https://instagram.com/p/IMAGE');select news_confirm_publication('00000000-0000-4000-8000-000000000003','https://instagram.com/reel/VIDEO');`);
 const after=(await db.query('select * from ai_news_website_feed')).rows[0];assert.equal(after.slug,before.slug);assert.equal(after.published_at.getTime(),before.published_at.getTime());assert.equal(after.social_links.instagram,'https://instagram.com/p/IMAGE');assert.equal(after.video_links.instagram,'https://instagram.com/reel/VIDEO');
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from news_manual_dispatches'),/permission denied/);await assert.rejects(db.query(`select news_confirm_publication('00000000-0000-4000-8000-000000000002',null)`),/permission denied/);await db.close();
});
