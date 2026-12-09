import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
test('custom journal accounts and templates remain balanced, tax treatment explicit',()=>{
 const ledger={exports:{},Error},auto={exports:{},Error};
 vm.runInNewContext(compile('lib/command-center/accounting/ledger.ts'),ledger);
 vm.runInNewContext(compile('lib/command-center/accounting/automatic.ts'),auto);
 const lines=auto.exports.suggestConfiguredJournal('69999999','1010','recoverable',10000,1300);
 const draft={date:'2026-12-01',description:'Custom expense',currency:'CAD',lines};
 assert.equal(ledger.exports.validateJournal(draft,new Set(['69999999','1010','1200'])).debitCents,11300);
 assert.throws(()=>ledger.exports.validateJournal(draft,new Set(['1010','1200'])));
 assert.throws(()=>auto.exports.suggestConfiguredJournal('1010','1010','none',100,0));
 assert.throws(()=>auto.exports.suggestConfiguredJournal('69999999','1010','none',100,1));
});
const actor='11111111-1111-4111-8111-111111111111';
const payload={businessId:'biz',customerId:'customer',productId:'product',customerPage:1,productPage:1,confirmation:'CREATE ONE DRAFT TEST'};
function harness({allow=true,verifiedDraft=true,duplicate=false,uncertain=false}={}){
 const calls=[],writes=[],exports={};let row=null;
 const scalar=name=>({kind:'SCALAR',name});
 const input=name=>({kind:'INPUT_OBJECT',name});
 const field=(name,type)=>({name,type,defaultValue:null});
 const db={from:table=>{assert.equal(table,'accounting_wave_write_tests');const chain={select:()=>chain,eq:()=>chain,insert:v=>{writes.push(['reserve',v]);row=v;return chain},update:v=>{writes.push(['finish',v]);row={...row,...v};return chain},single:async()=>duplicate&&writes.length===1?{error:{code:'23505'}}:{data:{id:actor},error:null},maybeSingle:async()=>({data:row,error:null})};return chain}};
 const fetch=async(url,opts)=>{
  const b=JSON.parse(opts.body);calls.push(b);let data;
  if(b.query.includes('DraftTestBusiness'))data={businesses:{edges:[{node:{id:'biz',name:'Linkoteq'}}]}};
  else if(b.query.includes('DraftTestSelection'))data={business:{id:'biz',customers:{edges:[{node:{id:'customer',name:'Test customer'}}]},products:{edges:[{node:{id:'product',name:'Test product'}}]}}};
  else if(b.query.includes('DraftTestSchema'))data={__schema:{mutationType:{fields:[{name:'invoiceCreate',description:verifiedDraft?'Creates a draft invoice.':'Creates an invoice.',args:[{name:'input',type:{kind:'NON_NULL',name:null,ofType:input('InvoiceCreateInput')}}]}]}}};
  else if(b.query.includes('DraftTestType'))data={__type:b.variables.name==='InvoiceCreateInput'?{name:'InvoiceCreateInput',inputFields:[field('businessId',scalar('ID')),field('customerId',scalar('ID')),field('items',{kind:'LIST',name:null,ofType:input('InvoiceItemInput')}),field('memo',scalar('String'))]}:{name:'InvoiceItemInput',inputFields:[field('productId',scalar('ID')),field('quantity',scalar('Decimal')),field('unitPrice',scalar('Decimal'))]}};
  else if(b.query.startsWith('mutation ')){if(uncertain)throw Error('timeout');data={invoiceCreate:{didSucceed:true,invoice:{id:'draft1',status:'DRAFT'}}}};
  else throw Error('Unexpected query');
  return {ok:true,json:async()=>({data})};
 };
 vm.runInNewContext(compile('app/api/admin/access-manager/accounting/wave-draft-test/route.ts'),{exports,Error,AbortSignal,fetch,process:{env:{WAVE_ACCESS_TOKEN:'fixture'}},require:n=>n==='next/server'?{NextResponse:Response}:n.endsWith('/accounting/server')?{accountingHeaders:{'Cache-Control':'private, no-store'},requireAccountingOwner:async()=>{if(!allow)throw Error('forbidden');return {db,user:{id:actor}}}}:{commandCenterError:()=>({status:403,error:'forbidden'})}});
 return {calls,writes,post:b=>exports.POST(new Request('https://example.test',{method:'POST',body:JSON.stringify(b)}))};
}
test('one explicit draft test uses only invoiceCreate; reservation precedes write',async()=>{
 const h=harness();const r=await h.post(payload);assert.equal(r.status,201);assert.equal((await r.json()).state,'draft_verified');
 const mutations=h.calls.filter(c=>c.query.startsWith('mutation '));assert.equal(mutations.length,1);assert.match(mutations[0].query,/invoiceCreate/);assert.doesNotMatch(mutations[0].query,/invoiceSend|invoiceApprove/);assert.equal(mutations[0].variables.input.items[0].unitPrice,'0.01');assert.equal(h.writes[0][0],'reserve');assert.equal(h.writes[1][1].state,'draft_verified');
});
test('no mutation for unauthorized, unverified draft schema or duplicate reservation',async()=>{
 for(const opts of [{allow:false},{verifiedDraft:false},{duplicate:true}]){
  const h=harness(opts),r=await h.post(payload);assert.ok(r.status>=400);assert.equal(h.calls.filter(c=>c.query.startsWith('mutation ')).length,0);
 }
 const h=harness({uncertain:true});const r=await h.post(payload);assert.equal(r.status,502);assert.equal(h.writes[1][1].state,'uncertain');assert.equal(h.calls.filter(c=>c.query.startsWith('mutation ')).length,1);
});
