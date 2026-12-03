import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const root='supabase/functions/seo-weekly-report/';
function load(path,extra={}){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;const c={exports:{},URL,URLSearchParams,Response,AbortSignal,Intl,TextEncoder,Date,Set,...extra};vm.runInNewContext(code,c);return c.exports;}
const {periods,change,configuration,connectionStatus,Collector,recommendations}=load(root+'collector.ts');
test('weekly windows use the Toronto date at UTC midnight and compare seven equal nonoverlapping days',()=>{
 const p=periods(new Date('2026-12-04T01:00:00Z'));assert.equal(p.end,'2026-11-30');assert.equal(p.start,'2026-11-24');assert.equal(p.previousEnd,'2026-11-23');assert.equal(p.previousStart,'2026-11-17');assert.equal(change(2,0),null);assert.equal(change(15,10),50);
});
test('missing Google credentials are needs_connection, never fabricated zero activity',async()=>{
 const c=configuration(()=>undefined);let calls=0;const s=await new Collector(c,async()=>{calls++;throw Error();}).google();assert.equal(calls,0);for(const r of Object.values(s)){assert.equal(r.status,'needs_connection');assert.equal(r.data,undefined);}assert.equal(connectionStatus(c).ga4.resource,'561630872');
});
test('source failures stay independent, provider aggregates stay intact, no writes to business or site',async()=>{
 const c=configuration(k=>({SEO_GOOGLE_CLIENT_ID:'id',SEO_GOOGLE_CLIENT_SECRET:'secret',SEO_GOOGLE_REFRESH_TOKEN:'refresh'})[k]);const calls=[];
 const fetcher=async(url,o)=>{calls.push({url:String(url),o});if(url.includes('oauth2'))return Response.json({access_token:'private-token'});if(url.includes('analyticsdata'))return Response.json({metricHeaders:[{name:'sessions'},{name:'activeUsers'}],rows:[{metricValues:[{value:'15'},{value:'9'}]}]});return Response.json({error:{message:'private-token'}},{status:403});};
 const s=await new Collector(c,fetcher).google();assert.equal(s.ga4.status,'ready');assert.equal(s.ga4.data.current.activeUsers,9);assert.equal(s.searchConsole.status,'unavailable');assert.equal(s.searchConsole.error,'google_permission_or_api_disabled');assert.equal(s.business.status,'needs_connection');assert(!JSON.stringify(s).includes('private-token'));assert(calls.filter(c=>!c.url.includes('oauth2')).every(c=>c.o.method==='POST'));
});
test('recommendations cite evidence and avoid inventing decline causes or low-volume opportunities',()=>{
 const r=recommendations({searchConsole:{status:'ready',data:{current:{clicks:5},previous:{clicks:20},queries:[{keys:['roof'],impressions:100,position:6,ctr:.01},{keys:['tiny'],impressions:2,position:6,ctr:.01}]}},ga4:{status:'needs_connection'}});
 assert(r.some(x=>x.evidence.includes('roof')));assert(!r.some(x=>x.evidence.includes('tiny')));assert(r.some(x=>x.evidence==='20 → 5'));assert(r.some(x=>x.source==='ga4'));
});
test('schema enforces private reports and atomic runner claims',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const db=new PGlite();await db.exec('create role anon; create role authenticated; create role service_role;');await db.exec(fs.readFileSync('supabase/migrations/20261203164456_command_center_seo.sql','utf8'));
 assert.equal((await db.query("select seo_claim_report('2026-11-24','2026-11-30') as ok")).rows[0].ok,true);assert.equal((await db.query("select seo_claim_report('2026-11-24','2026-11-30') as ok")).rows[0].ok,false);
 assert.equal((await db.query('select seo_claim_audit() as ok')).rows[0].ok,true);assert.equal((await db.query('select seo_claim_audit() as ok')).rows[0].ok,false);
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from seo_weekly_reports'),/permission denied/);await assert.rejects(db.query('select seo_claim_audit()'),/permission denied/);await db.close();
});
test('SEO tab is additive and free audit workflow has no private analytics secret or publication step',()=>{
 const ui=fs.readFileSync('app/admin/access-manager/OperationsWorkspace.tsx','utf8');for(const tab of ['blog','news','video','seo'])assert(ui.includes(`marketing === "${tab}"`));
 const workflow=fs.readFileSync('.github/workflows/seo-weekly-audit.yml','utf8');assert(!workflow.includes('secrets.'));assert(workflow.includes('contents: read'));assert(!workflow.includes('git push'));
});
const seoServer=load('lib/seo/server.ts',{process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'private-service'}},Buffer,fetch:async()=>new Response(null,{status:401}),require:name=>name==='@supabase/supabase-js'?{createClient:()=>({})}:name==='fflate'?{}:{requireCommandCenterOwner:async()=>{throw Error('forbidden');}}});
test('artifact reports reject foreign destinations, duplicate devices and invalid scores',()=>{
 const valid={schema:1,engine:'Lighthouse 13.6.0',generated_at:'2026-12-03T12:00:00Z',pages:[{url:'https://www.linkoteq.com/',strategy:'mobile',scores:{performance:75,accessibility:90,'best-practices':100,seo:null},issues:[]}]};
 assert.equal(seoServer.validateAudit(valid).pages[0].scores.performance,75);
 for(const modify of [r=>r.pages[0].url='https://evil.test/',r=>r.pages[0].scores.seo=999,r=>r.pages.push(r.pages[0])]){const bad=structuredClone(valid);modify(bad);assert.throws(()=>seoServer.validateAudit(bad),/invalid_audit/);}
});
test('runner authentication never accepts an unverified decoded service role',async()=>{
 const token='Bearer header.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.forged';
 await assert.rejects(seoServer.seoContext(new Request('https://test',{headers:{Authorization:token}}),true),/forbidden/);
});
test('successful empty Google responses remain missing data rather than zero activity or a decline',async()=>{
 const c=configuration(k=>({SEO_GOOGLE_CLIENT_ID:'id',SEO_GOOGLE_CLIENT_SECRET:'secret',SEO_GOOGLE_REFRESH_TOKEN:'refresh'})[k]);
 const s=await new Collector(c,async url=>url.includes('oauth2')?Response.json({access_token:'t'}):url.includes('analyticsdata')?Response.json({metricHeaders:[{name:'sessions'}],rows:[]}):Response.json({rows:[]})).google();
 assert.equal(s.ga4.data.current.sessions,null);assert.equal(s.searchConsole.data.current.clicks,null);assert(!recommendations(s).some(x=>x.title.includes('افت')));
});
