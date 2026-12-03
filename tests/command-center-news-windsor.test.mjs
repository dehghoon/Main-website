import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(path,require){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const c={exports:{},URL,Response,AbortSignal,Set,require};vm.runInNewContext(code,c);return c.exports;}
const direct=load('supabase/functions/news-manual-publish/direct.ts');
const {WindsorPublisher,windsorPlan,windsorResult,fallbackAllowed}=load('supabase/functions/news-manual-publish/windsor.ts',()=>direct);
const job=(platform,kind='image')=>({platform,kind,description:'Approved engineering news copy',hashtags:'#BIM'});
test('fallback permits only explicit token rejection; proxy errors and timeouts stay uncertain',async()=>{
 for(const [status,data,allowed] of [[403,{error:{code:200}},true],[400,{error:{code:190}},true],[403,{code:'ACCESS_DENIED'},true],[403,{error:{message:'proxy'}},false],[500,{error:{code:200}},false]]){
  const p=new direct.DirectPublisher({metaToken:'test',pageId:'1469341496252250',graphVersion:'v25.0'},async()=>Response.json(data,{status}));
  try{await p.publish(job('facebook'),['x'],{});assert.fail();}catch(e){assert.equal(fallbackAllowed(e),allowed);}
 }
 assert.equal(fallbackAllowed(new Error('timeout')),false);
});
test('alternate provider preserves caption, carousel order, media kind and company destinations',()=>{
 const p=windsorPlan(job('instagram'),['a','b','c','d','e']);assert.equal(p.action,'create_carousel_post');assert.deepEqual([...p.params.image_urls],['a','b','c','d','e']);assert.equal(p.account,'17841466780429234');
 assert.equal(windsorPlan(job('facebook'),['collage']).account,'1469341496252250');assert.equal(windsorPlan(job('linkedin'),['collage']).account,'10945024');
 for(const platform of ['facebook','linkedin','instagram'])assert.equal(windsorPlan(job(platform,'video'),['movie']).action,'create_video_post');
});
test('receipts require one final ID; failures, processing, wrong Page and media-upload IDs are not posts',()=>{
 assert.equal(windsorResult({result:'Published photo post to Facebook Page 1469341496252250. Photo id: 123. Post id: 1469341496252250_456.'},'facebook'),'1469341496252250_456');
 assert.equal(windsorResult({result:'Published a post to LinkedIn organization 10945024. Post URN: urn:li:share:123.'},'linkedin'),'urn:li:share:123');
 for(const value of [{result:'Published. Photo id: 123.'},{post_id:'111_456'},{error:'failed',post_id:'1469341496252250_456'},{status:'processing',video_urn:'urn:li:video:abc'},{post_id:'1469341496252250_456',result:{post_id:'1469341496252250_789'}}])assert.equal(windsorResult(value,'facebook'),null);
});
test('one write only, following discovery; ambiguous success or timeout never retries',async()=>{
 for(const mode of ['ok','missing','timeout']){
  const calls=[],states=[];
  const p=new WindsorPublisher('private-key',async(_url,opts={})=>{calls.push(opts.method||'GET');if(!opts.method)return Response.json([{id:'create_photo_post'}]);if(mode==='timeout')throw Error('network');return Response.json(mode==='ok'?{post_id:'1469341496252250_456'}:{result:'accepted'});});
  if(mode==='ok')assert.equal(await p.publish(job('facebook'),['media'],async s=>states.push(s)),'1469341496252250_456');else await assert.rejects(p.publish(job('facebook'),['media'],async s=>states.push(s)),/windsor_outcome_unknown/);
  assert.deepEqual(calls,['GET','POST']);assert.equal(states[0].provider,'windsor');assert(!JSON.stringify(states).includes('private-key'));
 }
});
test('unavailable action performs no outgoing publication',async()=>{
 let n=0;const p=new WindsorPublisher('key',async()=>{n++;return Response.json([]);});await assert.rejects(p.publish(job('facebook'),['media'],async()=>{}),/action_unavailable/);assert.equal(n,1);
});
