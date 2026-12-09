import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compile=(path)=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{}};vm.runInNewContext(compile('lib/command-center/accounting/attachment.ts'),ctx);
const {identifyAttachment,attachmentFilename,MAX_ATTACHMENT_BYTES}=ctx.exports;
test('attachment signature, size and filename controls',()=>{
 assert.equal(identifyAttachment(new Uint8Array([37,80,68,70,45,49,46,55])),'application/pdf');
 assert.equal(identifyAttachment(new Uint8Array([137,80,78,71,13,10,26,10])),'image/png');
 assert.equal(identifyAttachment(new Uint8Array([255,216,255,224,0,0,0,0])),'image/jpeg');
 assert.equal(identifyAttachment(new Uint8Array(8)),null);
 assert.equal(identifyAttachment(new Uint8Array(MAX_ATTACHMENT_BYTES+1)),null);
 assert.equal(attachmentFilename('../bad\\file.pdf'),'.._bad_file.pdf');
});
const source=compile('app/api/admin/access-manager/accounting/documents/route.ts');
const id='11111111-1111-4111-8111-111111111111';
function harness({auth=true,rpcError=null}={}){
 const calls=[];
 const db={rpc:async(name,args)=>{calls.push({name,args});return rpcError?{error:{message:rpcError}}:{data:id,error:null}}};
 const exports={};vm.runInNewContext(source,{exports,Error,require:name=>{
  if(name==='next/server')return {NextResponse:Response};
  if(name.endsWith('/accounting/server'))return {accountingHeaders:{'Cache-Control':'private, no-store'},requireAccountingOwner:async()=>{if(!auth)throw Error('forbidden');return {user:{id},db}}};
  if(name.endsWith('/command-center/server'))return {commandCenterError:e=>({error:e.message,status:403})};
  throw Error('unexpected dependency '+name);
 }});
 return {calls,post:b=>exports.POST(new Request('https://example.test',{method:'POST',body:JSON.stringify(b)}))};
}
const draft={key:id,date:'2026-12-01',description:'Test',currency:'CAD',lines:[{code:'1100',debit:100,credit:0},{code:'4010',debit:0,credit:100}]};
test('draft route requires owner and restricts mutation to atomic draft RPC',async()=>{
 const unauthorized=harness({auth:false});assert.equal((await unauthorized.post(draft)).status,403);assert.equal(unauthorized.calls.length,0);
 const h=harness();const res=await h.post(draft);assert.equal(res.status,201);assert.equal((await res.json()).posted,false);assert.equal(h.calls[0].name,'accounting_save_journal_draft');assert.equal(h.calls[0].args.p_actor,id);
 for(const b of [{...draft,currency:'USD'},{...draft,lines:[{code:'1100',debit:1,credit:1},draft.lines[1]]}]){
 const t=harness();assert.equal((await t.post(b)).status,400);assert.equal(t.calls.length,0);}
 const locked=harness({rpcError:'period_locked'});assert.equal((await locked.post(draft)).status,400);
 const duplicate=harness({rpcError:'idempotency_conflict'});assert.equal((await duplicate.post(draft)).status,409);
});
test('attachment route keeps blobs private and quarantined',()=>{
 const route=fs.readFileSync('app/api/admin/access-manager/accounting/attachments/route.ts','utf8');
 assert.ok(route.includes('requireAccountingOwner'));assert.ok(route.includes('upsert:false'));assert.ok(route.includes('accounting_confirm_attachment'));assert.ok(route.includes('reviewStatus:"quarantined"'));assert.ok(!route.includes('getPublicUrl'));assert.ok(!route.includes('createSignedUrl'));
});
