import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const code=ts.transpileModule(fs.readFileSync('app/api/admin/access-manager/accounting/accounts/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness({auth='owner',url='https://xssiwlwlsyxrwdbninqe.supabase.co',error=false,partial=false,empty=false}={}){
 const calls=[];const data=empty?[]:[{id:'a1',code:'1100',name:'Accounts receivable',account_class:'asset',account_group:'Current assets',normal_balance:'debit',is_active:true,is_postable:true}];
 const chain={order:()=>chain,limit:async()=>({data,count:partial?2:data.length,error:error?{}:null})};
 const supabase={from:table=>{calls.push(table);return {select:()=>chain}}};
 const ctx={exports:{},Error,process:{env:{NEXT_PUBLIC_SUPABASE_URL:url}},require:name=>name==='next/server'?{NextResponse:Response}:{requireCommandCenterOwner:async()=>{if(auth!=='owner')throw Error(auth==='anonymous'?'authentication_required':'forbidden');return {supabase}},commandCenterError:e=>({error:e.message,status:e.message==='authentication_required'?401:e.message==='forbidden'?403:503})}};
 vm.runInNewContext(code,ctx);
 return {calls,run:()=>ctx.exports.GET(new Request('https://example.test'))};
}
test('owner sees stored chart rather than hardcoded account template',async()=>{
 const h=harness(),r=await h.run(),b=await r.json();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(b.source,'database');assert.equal(b.count,1);assert.equal(b.accounts[0].code,'1100');assert.equal(b.waveMapped,false);assert.deepEqual(h.calls,['accounting_accounts']);
});
test('chart fails closed for unauthorized, wrong project, database errors and partial data',async()=>{
 for(const [options,status] of [[{auth:'anonymous'},401],[{auth:'employee'},403],[{url:'https://wrong.supabase.co'},503],[{error:true},503],[{partial:true},503],[{empty:true},503]]){
  const h=harness(options),r=await h.run();assert.equal(r.status,status);assert.equal((await r.json()).accounts,undefined);if(options.auth||options.url)assert.equal(h.calls.length,0);
 }
});
