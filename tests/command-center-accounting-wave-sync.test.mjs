import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const helper=compile('lib/command-center/accounting/wave.ts');
const route=compile('app/api/admin/access-manager/accounting/wave-sync/route.ts');
const valid={customerId:'customer',productId:'product',invoiceDate:'2026-12-09',dueDate:'2027-01-09',description:'TEST - DO NOT SEND',amountCents:100};
const id='12345678-1234-1234-1234-123456789012';
function harness({wrongBusiness=false,enabled=false,deny=false,status='approved',fail=false,token='secret',readFailure=null,failInvoices=false}={}){
 const calls=[],exports={},rExports={};
 const business='QnVzaW5lc3M6OTZkMzliYjYtNTQ1OC00YTA2LWIyNWYtNWFmOTdiYzAxM2M5';
 const row={id,created_by:'owner',status,payload:valid,wave_invoice_number:'LT-TEST'};
 const edges=nodes=>({edges:nodes.map(node=>({node}))});
 const data={business:{id:business,name:wrongBusiness?'Personal':'Linkoteq',accounts:{...edges([{id:'account',name:'Sales'}]),pageInfo:{currentPage:1,totalPages:1}},customers:edges([{id:'customer',name:'Customer'}]),products:edges([{id:'product',name:'Product',isSold:true},{id:'purchase',name:'Purchase only',isSold:false}]),invoices:edges([])}};
 vm.runInNewContext(helper,{exports,require:()=>({}),process:{env:{WAVE_ACCESS_TOKEN:token}},AbortSignal,fetch:async(url,opts)=>{const b=JSON.parse(opts.body);calls.push(b);if(b.query.startsWith('mutation')){if(fail)throw Error('network');return {ok:true,json:async()=>({data:{invoiceCreate:{didSucceed:true,invoice:{id:'wave-invoice',invoiceNumber:'LT-TEST',status:'DRAFT'}}}})}}if(failInvoices&&b.query.startsWith('query LinkoteqInvoices'))return {ok:true,json:async()=>({errors:[{message:'invoice schema error'}]})};if(readFailure==='http')return {ok:false,status:503};if(readFailure==='graphql')return {ok:true,json:async()=>({errors:[{message:'provider error'}]})};return {ok:true,json:async()=>({data})}}});
 const db={from:()=>{let patch=null,filters={};const q={select:()=>q,eq:(k,v)=>{filters[k]=v;return q},update:p=>{patch=p;return q},maybeSingle:async()=>{if(filters.status&&filters.status!==row.status)return {data:null};if(patch)Object.assign(row,patch);return {data:{...row}}},then:resolve=>{if(patch&&(!filters.status||filters.status===row.status))Object.assign(row,patch);return Promise.resolve({data:null}).then(resolve)}};return q}};
 vm.runInNewContext(route,{exports:rExports,process:{env:{WAVE_DRAFT_WRITE_ENABLED:enabled?'true':'false'}},require:n=>n==='next/server'?{NextResponse:Response}:n.endsWith('/wave')?exports:n.endsWith('/accounting/server')?{accountingHeaders:{'Cache-Control':'private, no-store'},requireAccountingOwner:async()=>{if(deny)throw Error('forbidden');return {db,user:{id:'owner'}}}}:{commandCenterError:()=>({error:'unavailable',status:403})}});
 return {exports,calls,row,run:(action,confirm=true)=>rExports.POST(new Request('https://example.test',{method:'POST',body:JSON.stringify({action,id,confirm})}))};
}
test('validates amounts and dates; ignores caller business, status and tax fields',()=>{
 const h=harness(); const d=h.exports.validateInvoiceDraft({...valid,businessId:'personal',status:'SAVED'});
 assert.ok(d);assert.equal(h.exports.validateInvoiceDraft({...valid,amountCents:1.5}),null);assert.equal(h.exports.validateInvoiceDraft({...valid,invoiceDate:'2026-02-30'}),null);
 const i=h.exports.invoiceInput(d,'LT-TEST');assert.equal(i.status,'DRAFT');assert.equal(i.currency,'CAD');assert.equal(i.items[0].unitPrice,'1.00');assert.notEqual(i.businessId,'personal');
});
test('rejects wrong business and excludes purchase-only products',async()=>{await assert.rejects(harness({wrongBusiness:true}).exports.readLinkoteqWave());const x=await harness().exports.readLinkoteqWave();assert.equal(x.products.length,1);assert.equal(x.products[0].id,'product')});
test('owner access, disabled flag, approval and explicit confirmation block mutation',async()=>{
 for(const args of [{deny:true,enabled:true},{enabled:false},{enabled:true,status:'draft'}]){const h=harness(args);assert.notEqual((await h.run('transfer')).status,200);assert.equal(h.calls.length,0)}
 const h=harness({enabled:true});assert.notEqual((await h.run('transfer',false)).status,200);assert.equal(h.calls.length,0);
});
test('successful transfer writes exactly once; repeat and uncertain outcomes cannot retry',async()=>{
 const h=harness({enabled:true});assert.equal((await h.run('transfer')).status,200);assert.equal(h.row.status,'transferred');assert.notEqual((await h.run('transfer')).status,200);assert.equal(h.calls.filter(c=>c.query.startsWith('mutation')).length,1);
 const u=harness({enabled:true,fail:true});assert.equal((await u.run('transfer')).status,409);assert.equal(u.row.status,'uncertain');assert.equal((await u.run('transfer')).status,409);assert.equal(u.calls.filter(c=>c.query.startsWith('mutation')).length,1);
});
test('migration denies browser writes and only permits draft lifecycle',()=>{const s=fs.readFileSync('supabase/migrations/20261209130000_linkoteq_wave_invoice_drafts.sql','utf8');assert.match(s,/enable row level security/i);assert.match(s,/revoke all .* from public,anon,authenticated/i);assert.match(s,/unique\(created_by,request_key\)/i)});

test('eight concurrent transfer attempts issue at most one Wave mutation for the same local draft',async()=>{
 const h=harness({enabled:true});
 const results=await Promise.all(Array.from({length:8},()=>h.run('transfer')));
 assert.equal(results.filter(r=>r.status===200).length,1);
 assert.equal(h.calls.filter(c=>c.query.startsWith('mutation')).length,1);
 assert.equal(h.row.status,'transferred');
});
test('wrong provider business prevents any transfer mutation',async()=>{
 const h=harness({enabled:true,wrongBusiness:true});
 assert.notEqual((await h.run('transfer')).status,200);
 assert.equal(h.calls.filter(c=>c.query.startsWith('mutation')).length,0);
 assert.equal(h.row.status,'approved');
});
test('uncertain transfer reconciliation is read-only and never resets status',async()=>{
 const h=harness({enabled:true,status:'uncertain'});
 const r=await h.run('reconcile');
 assert.equal(r.status,200);
 const b=await r.json();
 assert.equal(b.status,'manual_review_required');
 assert.equal(b.retryAllowed,false);
 assert.equal(h.row.status,'uncertain');
 assert.ok(h.calls.every(c=>c.query.startsWith('query')));
});
test('transfer always sends a DRAFT only, with pinned business and explicit CAD pricing',async()=>{
 const h=harness({enabled:true});
 assert.equal((await h.run('transfer')).status,200);
 const {query,variables}=h.calls.find(c=>c.query.startsWith('mutation'));
 assert.match(query,/invoiceCreate\(/);
 assert.doesNotMatch(query,/invoiceApprove|invoiceSend|paymentCreate/);
 assert.equal(variables.input.businessId,h.exports.LINKOTEQ_WAVE_BUSINESS_ID);
 assert.equal(variables.input.status,'DRAFT');
 assert.equal(variables.input.currency,'CAD');
 assert.equal(variables.input.items[0].unitPrice,'1.00');
 assert.deepEqual(variables.input.items[0].taxes,[]);
});
test('missing credential and provider read failures block all mutations',async()=>{
 for(const args of [{token:''},{readFailure:'http'},{readFailure:'graphql'}]){
  const h=harness({enabled:true,...args});
  assert.notEqual((await h.run('transfer')).status,200);
  assert.equal(h.calls.filter(c=>c.query.startsWith('mutation')).length,0);
  assert.equal(h.row.status,'approved');
 }
});

test('invoice collection failure preserves account/customer/product reads and blocks transfer',async()=>{const h=harness({enabled:true,failInvoices:true});const x=await h.exports.readLinkoteqWave();assert.equal(x.accounts.length,1);assert.equal(x.verified.accounts,true);assert.equal(x.verified.customers,true);assert.equal(x.verified.products,true);assert.equal(x.verified.invoices,false);assert.equal((await h.run('transfer')).status,409);assert.equal(h.calls.filter(c=>c.query.startsWith('mutation')).length,0);});
