import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const code=ts.transpileModule(fs.readFileSync('app/api/admin/access-manager/accounting/wave-probe/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness({token='test-secret',auth='owner',http=200,body={data:{businesses:{edges:[{node:{id:'private-id',name:'private-name'}}]}}},networkError=false}={}){
 const calls=[];
 const ctx={exports:{},process:{env:{WAVE_ACCESS_TOKEN:token}},AbortSignal,Error,
 require:name=>name==='next/server'?{NextResponse:Response}:{
 requireCommandCenterOwner:async()=>{if(auth!=='owner')throw Error(auth==='anonymous'?'authentication_required':'forbidden');},
 commandCenterError:e=>({status:e.message==='authentication_required'?401:403,error:e.message})},
 fetch:async(url,options)=>{calls.push({url,options});if(networkError)throw Error('private error '+token);return {ok:http===200,status:http,json:async()=>body};}};
 vm.runInNewContext(code,ctx);
 return {calls,run:()=>ctx.exports.GET(new Request('https://example.test'))};
}
test('only authorized owner can access fixed read-only Wave probe; secrets and provider records never returned',async()=>{
 const h=harness(),r=await h.run();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
 const result=await r.json();assert.deepEqual(result,{status:'business_read_verified',businessesReturned:1,writeVerified:false});
 assert.equal(h.calls.length,1);const {url,options}=h.calls[0];assert.equal(url,'https://gql.waveapps.com/graphql/public');assert.equal(options.headers.Authorization,'Bearer test-secret');assert.equal(options.redirect,'error');
 assert.match(JSON.parse(options.body).query,/^query LinkoteqConnectionProbe/);assert.doesNotMatch(options.body,/mutation/i);
 for(const [auth,status] of [['anonymous',401],['employee',403]]){const x=harness({auth});assert.equal((await x.run()).status,status);assert.equal(x.calls.length,0);}
});
test('missing token, provider rejection, empty businesses and invalid responses never claim verification',async()=>{
 for(const [config,status,expected] of [
 [{token:''},503,'not_configured'],[{http:403},502,'wave_http_error'],
 [{body:{errors:[{message:'private'}]}},502,'wave_graphql_error'],
 [{body:{data:{businesses:{edges:[]}}}},200,'no_accessible_businesses'],
 [{body:{data:{}}},502,'unexpected_wave_response'],[{networkError:true},502,'wave_request_failed']]){
  const h=harness(config),r=await h.run();assert.equal(r.status,status);const result=await r.json();assert.equal(result.status,expected);
  assert.doesNotMatch(JSON.stringify(result),/test-secret|private error|private-name/);
  if(!config.token&&config.token==='')assert.equal(h.calls.length,0);
 }
});
test('Accounting remains inside the existing owner section and Wave probe never requests arbitrary operations',()=>{
 const page=fs.readFileSync('app/admin/access-manager/page.tsx','utf8');
 assert.match(page,/"Timesheet","Accounting","Weblog"/);
 assert.match(page,/section==="Accounting"\?<AccountingWaveProbe token=\{token\} language=\{language\}/);
 assert.ok(page.indexOf('state==="allowed"&&owner&&')<page.indexOf('section==="Accounting"?<AccountingWaveProbe'));
});
