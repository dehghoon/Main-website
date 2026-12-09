import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as pdf from 'pdf-lib';
import * as crypto from 'node:crypto';
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ledger={exports:{},Error};vm.runInNewContext(compile('lib/command-center/accounting/ledger.ts'),ledger);
const id='11111111-1111-4111-8111-111111111111';
const payload={profileId:id,month:'2026-11',payDate:'2026-11-30',kind:'full_time',annualSalaryCents:7200000,reviewed:true,reference:'Synthetic fixture',incomeTaxCents:90000,cppCents:30000,cpp2Cents:0,eiCents:10000,employerCppCents:30000,employerCpp2Cents:0,employerEiCents:14000};
function harness({authorized=true,configured=true}={}){
 const calls=[];
 const writes=[];const db={rpc:async(name,args)=>{writes.push({name,args});return {data:id,error:null}},from:table=>{calls.push(table);const chain={select:()=>chain,eq:()=>chain,gte:()=>chain,lt:()=>chain,maybeSingle:async()=>({data:table==='payroll_workers'?(configured?{employment_kind:'full_time',classification_reviewed:true,province_of_employment:'ON',start_date:'2026-01-01',end_date:null,active:true,payroll_compensation_versions:[{effective_from:'2026-01-01',effective_to:null,basis:'annual_salary',annual_salary_cents:7200000}]}:null):{full_name:'Test Employee'},error:null}),limit:async()=>({data:[{duration_minutes:120}],count:1,error:null})};return chain;}};
 const exports={};vm.runInNewContext(compile('app/api/admin/access-manager/accounting/payroll-draft/route.ts'),{exports,Error,Promise,Uint8Array,require:n=>n==='next/server'?{NextResponse:Response}:n==='pdf-lib'?pdf:n==='node:crypto'?crypto:n.endsWith('/accounting/server')?{accountingHeaders:{'Cache-Control':'private, no-store'},requireAccountingOwner:async()=>{if(!authorized)throw Error('forbidden');return {db,user:{id}}}}:n.endsWith('/ledger')?ledger.exports:{commandCenterError:()=>({status:403,error:'forbidden'})}});
 return {calls,writes,post:b=>exports.POST(new Request('https://example.test',{method:'POST',body:JSON.stringify(b)}))};
}
test('payroll draft creates a real PDF with synthetic reviewed inputs; no write APIs invoked',async()=>{
 const h=harness(),r=await h.post(payload);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.match(r.headers.get('content-disposition'),/draft/);
 const bytes=new Uint8Array(await r.arrayBuffer());assert.equal(Buffer.from(bytes.slice(0,5)).toString(),'%PDF-');assert.equal((await pdf.PDFDocument.load(bytes)).getPageCount(),1);assert.deepEqual(h.calls,['profiles','time_entries','payroll_workers']);
});
test('payroll rejects employee impersonation, contractors and unreviewed or missing deductions',async()=>{
 const deny=harness({authorized:false});assert.equal((await deny.post(payload)).status,403);assert.equal(deny.calls.length,0);
 for(const b of [{...payload,kind:'contractor'},{...payload,reviewed:false},{...payload,eiCents:undefined}]){
 const h=harness();assert.equal((await h.post(b)).status,400);assert.equal(h.calls.length,0);}
});
test('mobile workspace uses grid navigation and visible actions',()=>{
 const css=fs.readFileSync('app/admin/access-manager/operations.module.css','utf8');
 const c=fs.readFileSync('app/admin/access-manager/AccountingWaveProbe.tsx','utf8');
 assert.match(css,/\.accountingNav\s*\{\s*display:grid/);assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);assert.match(c,/New journal draft/);assert.match(c,/Payroll & pay statements/);assert.match(c,/wave-businesses/);assert.ok(!c.includes('overflowX:"auto"'));
});

test('PDF refuses missing or altered compensation agreement',async()=>{assert.equal((await harness({configured:false}).post(payload)).status,409);assert.equal((await harness().post({...payload,annualSalaryCents:7200001})).status,409);});

test('payroll journal draft is balanced and uses a stable employee-month key',async()=>{const h=harness();const a=await h.post({...payload,action:'save_journal'}),b=await h.post({...payload,action:'save_journal'});assert.equal(a.status,201);assert.equal(b.status,201);assert.equal(h.writes[0].name,'accounting_save_journal_draft');assert.equal(h.writes[0].args.p_key,h.writes[1].args.p_key);const l=h.writes[0].args.p_lines;assert.equal(l.reduce((n,x)=>n+x.debit,0),l.reduce((n,x)=>n+x.credit,0));assert.equal((await a.json()).posted,false);});
