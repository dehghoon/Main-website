import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source=fs.readFileSync('lib/seo/geo.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{},Date,Set,Math,Number,Object,String};
vm.runInNewContext(code,ctx);
const {geoVisibility,geoOpportunityScore,geoOpportunitySnapshots}=ctx.exports;
const topic='NBCC 2020 roof snow load';
const observation=(engine,query,mention,citation,observed_at='2026-12-10T12:00:00.000Z')=>({
 id:engine+query,topic,query_text:query,engine,market:'CA',mention_found:mention,citation_found:citation,
 citation_url:citation?'https://www.linkoteq.com/tools/snow-load':null,
 evidence_url:'https://chatgpt.com/share/public-example',observed_at,source:'manual_owner'
});

test('GEO reports missing evidence as unscored rather than zero and keeps CA/US separate',()=>{
 const out=geoVisibility([],Date.parse('2026-12-11T12:00:00Z'));
 assert.equal(out.find(x=>x.topic===topic&&x.market==='CA').trend[1].score,null);
 assert.equal(out.find(x=>x.topic===topic&&x.market==='US').trend[1].samples,0);
 const score=geoOpportunityScore({citationGap:null,productRelevance:null,technicalReadiness:null,commercialValue:null,independentEvidence:null});
 assert.equal(score.score,null);assert.equal(score.lower,0);assert.equal(score.upper,100);assert.equal(score.coverage,0);assert.equal(score.paidAuthorized,false);
});
test('Diverse observed sample uses 60% mentions and 40% citations; not site-wide AI search share',()=>{
 const now=Date.parse('2026-12-11T12:00:00Z');
 const rows=[observation('chatgpt','load calculation',true,true),observation('perplexity','roof snow',true,false),observation('chatgpt','roof snow',false,false)];
 const ca=geoVisibility(rows,now).find(x=>x.topic===topic&&x.market==='CA');
 assert.equal(ca.trend[1].samples,3);
 assert.equal(ca.trend[1].mentions,2);
 assert.equal(ca.trend[1].citations,1);
 assert.equal(ca.trend[1].score,53);
 assert.equal(geoVisibility([rows[0],rows[1]],now).find(x=>x.topic===topic&&x.market==='CA').trend[1].score,null);
 assert.equal(geoVisibility([rows[0],rows[0],rows[0]],now).find(x=>x.topic===topic&&x.market==='CA').trend[1].score,null);
 const opportunity=geoOpportunitySnapshots(rows,[],now).find(x=>x.topic===topic&&x.market==='CA');
 assert.equal(Math.round(opportunity.factors.citationGap),67);
 assert.equal(opportunity.score,null);
 assert.equal(opportunity.coverage,25);
});
test('Strategic GEO opportunity score requires all 25/25/20/20/10 factors',()=>{
 const f={citationGap:80,productRelevance:100,technicalReadiness:50,commercialValue:90,independentEvidence:40};
 const s=geoOpportunityScore(f);
 assert.equal(s.score,77); // 20 + 25 + 10 + 18 + 4
 assert.equal(s.coverage,100);
 assert.equal(s.paidAuthorized,false);
 const missing=geoOpportunityScore({...f,independentEvidence:null});
 assert.equal(missing.score,null);assert.equal(missing.coverage,90);assert.equal(missing.upper-missing.lower,10);
});
test('GEO tables have RLS, no public role access, and a service-role-only write path',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const db=new PGlite();
 await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
 for(const name of ['20261211210000_geo_visibility_private_observations.sql','20261211211000_geo_opportunity_private_owner_assessments.sql','20261211212000_geo_least_privilege.sql'])
  await db.exec(fs.readFileSync('supabase/migrations/'+name,'utf8'));
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  for(const table of ['geo_visibility_observations','geo_opportunity_assessments'])
   await assert.rejects(db.query('select * from public.'+table),/permission denied/);
 }
 await db.exec('set role service_role');
 await db.query("insert into public.geo_visibility_observations (topic,query_text,engine,market,mention_found,evidence_url,observed_at) values ('NBCC 2020 roof snow load','Canadian snow load','chatgpt','CA',true,'https://chatgpt.com/share/example',now())");
 assert.equal((await db.query('select count(*)::int as n from public.geo_visibility_observations')).rows[0].n,1);
 await assert.rejects(db.query('delete from public.geo_visibility_observations'),/permission denied/);
 await assert.rejects(db.query("update public.geo_visibility_observations set mention_found=false"),/permission denied/);
 await db.close();
});
test('GEO endpoints are owner-verified and do not call paid SEO or AI providers',()=>{
 const route=fs.readFileSync('app/api/admin/access-manager/geo/route.ts','utf8');
 assert.match(route,/seoContext\(request\)/);
 assert.doesNotMatch(route,/seoContext\(request,true\)/);
 assert.doesNotMatch(route,/DataForSEO|AI_GATEWAY|OPENAI_API_KEY/);
 assert.match(route,/geo_visibility_observations/);
 assert.match(route,/geo_opportunity_assessments/);
 const runner=fs.readFileSync('app/api/admin/access-manager/competitors/route.ts','utf8');
 assert.match(runner,/geoOpportunitySnapshots/);
 assert.match(runner,/geoObservations/);
});
