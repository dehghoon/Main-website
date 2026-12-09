import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const x={exports:{},Error};vm.runInNewContext(compile('lib/command-center/accounting/automatic.ts'),x);
test('all suggested templates balance in integer cents, including applicable GST/HST',()=>{
 for(const t of x.exports.journalTemplates){
  const l=x.exports.suggestJournal(t.key,10000);
  assert.equal(l.reduce((n,a)=>n+a.debitCents,0),l.reduce((n,a)=>n+a.creditCents,0));assert.equal(l[0].accountCode,t.debit);assert.equal(l[1].accountCode,t.credit);
 }
 const sale=x.exports.suggestJournal('sales_invoice',10000,1300);assert.equal(sale[0].debitCents,11300);assert.equal(sale[2].accountCode,'2200');assert.equal(sale[2].creditCents,1300);
 const purchase=x.exports.suggestJournal('expense',10000,1300);assert.equal(purchase[1].accountCode,'1200');assert.equal(purchase[2].creditCents,11300);
 assert.throws(()=>x.exports.suggestJournal('cash_transfer',10000,1300));assert.throws(()=>x.exports.suggestJournal('expense',0));
});
test('Wave query is fixed, read-only and restricted to selected returned business',async()=>{
 const calls=[],exports={};const body=[{data:{businesses:{edges:[{node:{id:'biz1',name:'Test business'}}]}}},{data:{business:{id:'biz1',name:'Test business',accounts:{edges:[{node:{id:'acc1',name:'Cash'}}],pageInfo:{currentPage:1,totalPages:1}}}}}];
 vm.runInNewContext(compile('app/api/admin/access-manager/accounting/wave-businesses/route.ts'),{exports,Error,AbortSignal,process:{env:{WAVE_ACCESS_TOKEN:'test-token'}},fetch:async(url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>body[calls.length-1]}},require:n=>n==='next/server'?{NextResponse:Response}:{requireCommandCenterOwner:async()=>({}),commandCenterError:()=>({status:503,error:'unavailable'})}});
 const r=await exports.GET({headers:new Headers(),nextUrl:new URL('https://example.test/?business=0&name=Test+business')});assert.equal(r.status,200);const result=await r.json();assert.equal(result.accounts[0].name,'Cash');assert.equal(result.writeEnabled,false);assert.equal(calls[1].variables.id,'biz1');assert.ok(calls.every(c=>c.query.startsWith('query ')));assert.ok(!JSON.stringify(result).includes('test-token'));
});

test('operational expense categories distinguish cloud, AI, marketing and credit-card settlements',()=>{const cases=[['hosting','6110','1010'],['ai_api','6120','1010'],['marketing','6130','1010'],['hosting_card','6110','2020'],['ai_api_card','6120','2020'],['software_card','6100','2020']];for(const [key,debit,credit] of cases){const l=x.exports.suggestJournal(key,10000,1300);assert.equal(l[0].accountCode,debit);assert.equal(l[1].accountCode,'1200');assert.equal(l[2].accountCode,credit);assert.equal(l[2].creditCents,11300)}const l=x.exports.suggestJournal('credit_card_payment',11300);assert.equal(l[0].accountCode,'2020');assert.equal(l[1].accountCode,'1010');assert.throws(()=>x.exports.suggestJournal('credit_card_payment',10000,1300));});
