import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as pdf from 'pdf-lib';
import * as crypto from 'node:crypto';
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ledger={exports:{},Error};vm.runInNewContext(compile('lib/command-center/accounting/ledger.ts'),ledger);
const engineCache=new Map();
function loadPayrollModule(name){
 if(engineCache.has(name))return engineCache.get(name);
 const exports={};engineCache.set(name,exports);
 new Function('require','exports',compile('lib/command-center/accounting/payroll-engine/'+name+'.ts'))(n=>{if(n==='node:crypto')return crypto;if(!n.startsWith('./'))throw Error('unexpected dependency: '+n);return loadPayrollModule(n.slice(2))},exports);
 return exports;
}
const engine=loadPayrollModule('contributions');
const statement={};new Function('require','exports',compile('lib/command-center/accounting/pay-statement.ts'))(n=>n==='node:fs'?fs:n==='node:path'?{join:(...p)=>p.join('/')}:n==='pdf-lib'?pdf:(()=>{throw Error('unexpected dependency '+n)})(),statement);
const id='11111111-1111-4111-8111-111111111111';
const workerId='22222222-2222-4222-8222-222222222222';
const payload={profileId:id,month:'2026-11',payDate:'2026-11-30',kind:'full_time',annualSalaryCents:7200000,reviewed:true,reference:'Synthetic fixture',incomeTaxCents:90000,cppCents:30000,cpp2Cents:0,eiCents:10000,employerCppCents:30000,employerCpp2Cents:0,employerEiCents:14000};
function harness({authorized=true,configured=true,approved=true,managerApproved=true,semi=false,stale=false,hourly=false,history=[],historyError=false}={}){
 const calls=[],writes=[],reads=[];
 const entries=[{id,work_date:'2026-11-03',duration_minutes:120}];
 const worker={id:workerId,employment_kind:'full_time',classification_reviewed:true,province_of_employment:'ON',start_date:'2026-01-01',end_date:null,active:true,payroll_compensation_versions:[{effective_from:'2026-01-01',effective_to:null,basis:hourly?'hourly':'annual_salary',annual_salary_cents:hourly?null:7200000,hourly_rate_cents:hourly?2500:null}]};
 const approval={id,source_snapshot:stale?[{...entries[0],duration_minutes:119}]:entries,approved_entry_ids:[id],approved_minutes:120};
 const db={rpc:async(name,args)=>{if(name==='accounting_read_payroll_ytd'){reads.push({name,args});return {data:history,error:historyError?{message:'unavailable'}:null}}writes.push({name,args});return {data:name==='accounting_prepare_regular_pay'?{journalId:id,eventId:args.p_event.id,paid:false,replayed:false}:id,error:null}},from:table=>{calls.push(table);const chain={select:()=>chain,eq:()=>chain,gte:()=>chain,lt:()=>chain,order:()=>chain,maybeSingle:async()=>({data:table==='payroll_workers'?(configured?worker:null):table==='payroll_time_approvals'?(approved?approval:null):table==='timesheet_manager_review_events'?(managerApproved?{approval_id:id}:null):table==='employee_payroll_settings'?{pay_schedule:semi?'semimonthly_first_16':'monthly_first',tax_profile:{year:2026,reviewed:true,ordinaryOption1Only:true,reference:'synthetic retained TD1',federalMode:'basic',federalClaimCents:0,ontarioMode:'basic',ontarioClaimCents:0,disabledDependants:0,dependantsUnder19:0,additionalTaxCents:0},cpp_status:'subject',ei_status:'subject'}:{full_name:'Test Employee'},error:null}),limit:async()=>({data:entries,count:entries.length,error:null})};return chain;}};
 // Run the PDF route in the host realm: pdf-lib validates native arrays and buffers.
 const exports={};
 const resolve=n=>n==='next/server'?{NextResponse:Response}:n==='pdf-lib'?pdf:n==='node:crypto'?crypto:n.endsWith('/accounting/server')?{accountingHeaders:{'Cache-Control':'private, no-store'},requireAccountingOwner:async()=>{if(!authorized)throw Error('forbidden');return {db,user:{id}}}}:n.endsWith('/accounting/pay-statement')?statement:n.endsWith('/ledger')?ledger.exports:n.endsWith('/payroll-engine/contributions')?engine:n.endsWith('/payroll-engine/regular-tax')?loadPayrollModule('regular-tax'):n.endsWith('/payroll-engine/ytd-storage')?loadPayrollModule('ytd-storage'):n.endsWith('/payroll-engine/operation')?loadPayrollModule('operation'):{commandCenterError:e=>{if(e.message!=='forbidden')throw e;return {status:403,error:'forbidden'}}};
 new Function('require','exports',compile('app/api/admin/access-manager/accounting/payroll-draft/route.ts'))(resolve,exports);
 return {calls,writes,reads,post:b=>exports.POST(new Request('https://example.test',{method:'POST',body:JSON.stringify(b)}))};
}
test('payroll draft creates a real PDF with synthetic reviewed inputs; no write APIs invoked',async()=>{
 const h=harness(),r=await h.post(payload);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.match(r.headers.get('content-disposition'),/draft/);
 const bytes=new Uint8Array(await r.arrayBuffer());assert.equal(Buffer.from(bytes.slice(0,5)).toString(),'%PDF-');assert.equal((await pdf.PDFDocument.load(bytes)).getPageCount(),1);assert.deepEqual(h.calls,['profiles','time_entries','payroll_workers','payroll_time_approvals','timesheet_manager_review_events','employee_payroll_settings']);
});
test('payroll rejects employee impersonation, contractors and unreviewed or missing deductions',async()=>{
 const deny=harness({authorized:false});assert.equal((await deny.post(payload)).status,403);assert.equal(deny.calls.length,0);
 for(const b of [{...payload,kind:'contractor'},{...payload,reviewed:false},{...payload,eiCents:undefined}]){
 const h=harness();assert.equal((await h.post(b)).status,400);assert.equal(h.calls.length,0);}
});
test('mobile workspace uses grid navigation and visible actions',()=>{
 const css=fs.readFileSync('app/admin/access-manager/operations.module.css','utf8');
 const c=fs.readFileSync('app/admin/access-manager/AccountingWaveProbe.tsx','utf8');
 assert.match(css,/\.accountingNav\s*\{\s*display:grid/);assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);assert.match(c,/onClick=\{\(\)=>setSection\(1\)\}[^>]*>\{fa\?[^\n]*?New expense or journal/);assert.match(c,/onClick=\{\(\)=>setSection\(5\)\}[^>]*>\{fa\?[^\n]*?New sales invoice/);assert.match(c,/Payroll & pay statements/);assert.match(c,/wave-businesses/);assert.ok(!c.includes('overflowX:"auto"'));
});

test('PDF refuses missing or altered compensation agreement',async()=>{assert.equal((await harness({configured:false}).post(payload)).status,409);assert.equal((await harness().post({...payload,annualSalaryCents:7200001})).status,409);});

test('payroll journal draft is balanced and uses a stable employee-month key',async()=>{const h=harness();const a=await h.post({...payload,action:'save_journal'}),b=await h.post({...payload,action:'save_journal'});assert.equal(a.status,201);assert.equal(b.status,201);assert.equal(h.writes[0].name,'accounting_save_journal_draft');assert.equal(h.writes[0].args.p_key,h.writes[1].args.p_key);const l=h.writes[0].args.p_lines;assert.equal(l.reduce((n,x)=>n+x.debit,0),l.reduce((n,x)=>n+x.credit,0));assert.equal((await a.json()).posted,false);});

test('unapproved or stale monthly time blocks PDF and journal',async()=>{for(const options of [{approved:false},{stale:true}]){const h=harness(options);assert.equal((await h.post({...payload,action:'save_journal'})).status,409);assert.equal(h.writes.length,0);}});
test('hourly base earnings use approved minutes and stored hourly rate',async()=>{const h=harness({hourly:true});const b={...payload,basis:'hourly',annualSalaryCents:undefined,incomeTaxCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0};const res=await h.post({...b,action:'save_journal'});assert.equal(res.status,201);assert.equal(h.writes[0].args.p_lines.reduce((n,l)=>n+l.debit,0),5000);});

test('Timesheet transfers the exact profile ID and work month to payroll and displays real source rows separately',()=>{const t=fs.readFileSync('app/admin/access-manager/AccountingTimesheet.tsx','utf8'),p=fs.readFileSync('app/admin/access-manager/AccountingPayroll.tsx','utf8'),w=fs.readFileSync('app/admin/access-manager/AccountingWaveProbe.tsx','utf8');assert.ok(t.includes('Payroll lists approved periods only.'));assert.ok(w.includes('initialPerson={payrollTarget?.person}'));assert.ok(w.includes('initialMonth={payrollTarget?.month}'));assert.ok(p.includes('e.userId===person&&e.workDate.slice(0,7)===month'));assert.ok(p.includes('Live Timesheet source'));assert.ok(p.includes('payroll actions remain disabled'));});

test('guided payroll retains separate recovery PDF and requires reviewed deductions for combined action',()=>{const p=fs.readFileSync('app/admin/access-manager/AccountingPayroll.tsx','utf8');assert.match(p,/generate\(false,true\)/);assert.match(p,/Generate pay statement \+ save payroll journal/);assert.match(p,/context\.approvalStatus!=="approved"/);assert.match(p,/submit\("prepare_both"\)/);assert.match(p,/X-Linkoteq-Journal-Draft-Id/);assert.match(p,/Journal saved, but PDF download failed/);});

test('combined payroll produces PDF and saves one balanced journal from one verified snapshot',async()=>{const h=harness();const r=await h.post({...payload,action:'prepare_both'});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(r.headers.get('X-Linkoteq-Journal-Draft-Id'),id);assert.equal(r.headers.get('X-Linkoteq-Payroll-Status'),'draft');assert.equal(h.writes.length,1);assert.equal(h.calls.length,6);assert.equal((await pdf.PDFDocument.load(new Uint8Array(await r.arrayBuffer()))).getPageCount(),1);const lines=h.writes[0].args.p_lines;assert.equal(lines.reduce((n,l)=>n+l.debit,0),lines.reduce((n,l)=>n+l.credit,0));});
test('combined action fails closed for stale approval, missing deductions and unknown action',async()=>{for(const [options,b] of [[{stale:true},payload],[{}, {...payload,eiCents:undefined}],[{},payload]]){const h=harness(options);const r=await h.post({...b,action:options.stale||b.eiCents===undefined?'prepare_both':'unsupported'});assert.ok(r.status>=400);assert.equal(h.writes.length,0)}});

const shadowBody={profileId:id,month:'2026-11',payDate:'2026-11-30',kind:'full_time',action:'shadow_calculate',shadow:{cppStatus:'subject',eiStatus:'subject',exemptionReference:'',historyReference:'synthetic opening balance',historyReviewed:true,regularCashOnly:true,fullYearEligibility:true,standardEmployerEi:true,ytd:engine.zeroYtd(2026)}};
test('owner-only shadow preview uses saved salary and approved time; no database or Wave writes',async()=>{
 const h=harness();const r=await h.post({...shadowBody,grossCents:99999999,canFinalize:true});assert.equal(r.status,200);const b=await r.json();
 assert.equal(b.grossCents,600000);assert.equal(b.status,'shadow_only');assert.equal(b.canFinalize,false);assert.equal(b.incomeTaxCents,null);assert.equal(b.netPayCents,null);assert.equal(b.craRemittanceCents,null);assert.equal(h.writes.length,0);
 assert.deepEqual(h.calls,['profiles','time_entries','payroll_workers','payroll_time_approvals','timesheet_manager_review_events','employee_payroll_settings']);assert.equal(r.headers.get('cache-control'),'private, no-store');
});
test('shadow route blocks unauthorized, stale approval, missing history, unreviewed exemption and wrong-year YTD',async()=>{
 for(const [options,body,status] of [[{authorized:false},shadowBody,403],[{stale:true},shadowBody,409],[{approved:false},shadowBody,409],[{}, {...shadowBody,shadow:{...shadowBody.shadow,ytd:undefined}},400],[{}, {...shadowBody,shadow:{...shadowBody.shadow,eiStatus:'exempt'}},400],[{}, {...shadowBody,shadow:{...shadowBody.shadow,ytd:engine.zeroYtd(2027)}},400]]){
 const h=harness(options);const r=await h.post(body);assert.equal(r.status,status);assert.equal(h.writes.length,0);
 }
});
test('pay-date selects the new year for a prior work month and no automatic finalization path exists',async()=>{
 const h=harness();const r=await h.post({...shadowBody,payDate:'2027-01-15',shadow:{...shadowBody.shadow,ytd:engine.zeroYtd(2027)}});assert.equal(r.status,200);assert.equal((await r.json()).edition,124);assert.equal(h.writes.length,0);
 const r2=await h.post({...shadowBody,action:'finalize'});assert.equal(r2.status,400);assert.equal(h.writes.length,0);
});
test('shadow UI remains separate from manually verified PDOC draft fields',()=>{
 const ui=fs.readFileSync('app/admin/access-manager/AccountingPayrollShadow.tsx','utf8'),parent=fs.readFileSync('app/admin/access-manager/AccountingPayroll.tsx','utf8');
 assert.match(parent,/AccountingPayrollShadow key=/);assert.match(ui,/shadow_calculate/);assert.match(ui,/b.canFinalize!==false/);assert.match(ui,/Not PDOC-validated/);assert.doesNotMatch(ui,/setDeductions/);assert.match(parent,/CRA Payroll Deductions Online Calculator/);
});

test('full tax shadow uses server gross, explicit year-specific tax claims, and never writes',async()=>{
 const h=harness(),taxProfile={year:2026,reviewed:true,ordinaryOption1Only:true,reference:'synthetic TD1',federalMode:'basic',federalClaimCents:0,ontarioMode:'basic',ontarioClaimCents:0,disabledDependants:0,dependantsUnder19:0,additionalTaxCents:0};
 const r=await h.post({...shadowBody,grossCents:1,shadow:{...shadowBody.shadow,taxProfile}});assert.equal(r.status,200);const b=await r.json();assert.equal(b.grossCents,600000);assert.ok(b.incomeTaxCents>0);assert.equal(b.verification,'CRA_FORMULA_DERIVED_NOT_PDOC_VERIFIED');assert.equal(b.canFinalize,false);assert.equal(b.netPayCents+b.incomeTaxCents+b.employeeContributionsCents,b.grossCents);assert.equal(h.writes.length,0);
 for(const tax of [null,{...taxProfile,year:2027},{...taxProfile,reviewed:false}]){const res=await h.post({...shadowBody,shadow:{...shadowBody.shadow,taxProfile:tax}});assert.equal(res.status,400);}
 assert.equal(h.writes.length,0);
});

const storedOpening={id:'opening',workerId,year:2026,sequence:1,key:'opening',sourceHash:'a'.repeat(64),payDate:'2026-01-01',kind:'OPENING',periodKey:null,reversalOf:null,payCount:0,amounts:{grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0,incomeTaxCents:0}};
const storedPay={...storedOpening,id:'prior-pay',sequence:2,key:'prior-pay',payDate:'2026-10-31',kind:'PAY',periodKey:'2026-10',payCount:1,amounts:{grossCents:600000,pensionableCents:600000,insurableCents:600000,cppCents:33965,cpp2Cents:0,eiCents:9780,employerCppCents:33965,employerCpp2Cents:0,employerEiCents:13692,incomeTaxCents:97514}};
const dbShadow={...shadowBody,shadow:{...shadowBody.shadow,historyMode:'database',historyReference:undefined,ytd:undefined}};
test('stored YTD binds owner, worker resolved from profile and pay year; uses recorded history and never writes',async()=>{
 const h=harness({history:[storedOpening,storedPay]});
 const r=await h.post({...dbShadow,workerId:id,grossCents:1});assert.equal(r.status,200);const b=await r.json();
 assert.equal(b.historySource,'supabase_readonly');assert.equal(b.historyVersion,2);assert.equal(b.priorPayCount,1);assert.equal(b.nextYtd.payCount,2);assert.equal(b.nextYtd.grossCents,1200000);assert.equal(b.canFinalize,false);
 assert.deepEqual(h.reads,[{name:'accounting_read_payroll_ytd',args:{p_actor:id,p_worker:workerId,p_year:2026}}]);assert.equal(h.writes.length,0);
});
test('stored history empty, corrupt, inaccessible, duplicated period and client override fail closed',async()=>{
 for(const [options,body,status,error] of [
  [{},dbShadow,409,'payroll_opening_required'],
  [{historyError:true},dbShadow,503,'payroll_history_unavailable'],
  [{history:[{...storedOpening,workerId:id}]},dbShadow,503,'payroll_history_unavailable'],
  [{history:[storedOpening,{...storedPay,periodKey:'2026-11'}]},dbShadow,409,'payroll_period_already_recorded'],
  [{history:[storedOpening]},{...dbShadow,shadow:{...dbShadow.shadow,ytd:engine.zeroYtd(2026)}},400,'invalid_database_history_request'],
  [{history:[storedOpening]},{...dbShadow,shadow:{...dbShadow.shadow,historyReviewed:false}},400,'history_review_required']
 ]){const h=harness(options);const r=await h.post(body);assert.equal(r.status,status);assert.equal((await r.json()).error,error);assert.equal(h.writes.length,0);}
 const deny=harness({authorized:false});assert.equal((await deny.post(dbShadow)).status,403);assert.equal(deny.reads.length,0);
 const stale=harness({stale:true});assert.equal((await stale.post(dbShadow)).status,409);assert.equal(stale.reads.length,0);
});

const reviewedTax={year:2026,reviewed:true,ordinaryOption1Only:true,reference:'synthetic TD1',federalMode:'basic',federalClaimCents:0,ontarioMode:'basic',ontarioClaimCents:0,disabledDependants:0,dependantsUnder19:0,additionalTaxCents:0};
const operationalBody={...dbShadow,shadow:{...dbShadow.shadow,taxProfile:reviewedTax}};
test('automatic prepare requires current server calculation, owner PDOC comparison and never appends YTD',async()=>{
 const h=harness({history:[storedOpening]});
 const preview=await (await h.post(operationalBody)).json();assert.equal(preview.operational.pdocRequired,true);assert.equal(h.writes.length,0);
 const b={...operationalBody,action:'automatic_prepare',calculationHash:preview.operational.calculationHash,confirmPrepare:true};
 assert.equal((await h.post(b)).status,400);
 const amounts=Object.fromEntries(loadPayrollModule('operation').deductionKeys.map(k=>[k,preview[k]]));
 const pdoc={reference:'synthetic comparison reference',reviewed:true,amounts};
 assert.equal((await h.post({...b,pdoc:{...pdoc,amounts:{...amounts,cppCents:amounts.cppCents+1}}})).status,400);
 assert.equal((await h.post({...b,calculationHash:'wrong',pdoc})).status,409);assert.equal(h.writes.length,0);
 const result=await h.post({...b,pdoc,incomeTaxCents:1,grossCents:1});
 assert.equal(result.status,200);assert.equal(result.headers.get('content-type'),'application/pdf');assert.ok(result.headers.get('X-Linkoteq-Payroll-Event-Id'));
 assert.equal(h.writes.length,1);assert.equal(h.writes[0].name,'accounting_prepare_regular_pay');
 assert.equal(h.writes[0].args.p_event.amounts.grossCents,600000);assert.equal(h.writes[0].args.p_event.amounts.incomeTaxCents,preview.incomeTaxCents);
 assert.equal(h.writes[0].args.p_expected,1);assert.equal(h.writes[0].args.p_pdoc.reviewed,true);
});

test('payroll UX explicitly selects ordinary settings, requires review, explains disabled calculation, and separates manual drafts',()=>{const ui=fs.readFileSync('app/admin/access-manager/AccountingPayrollShadow.tsx','utf8'),parent=fs.readFileSync('app/admin/access-manager/AccountingPayroll.tsx','utf8');assert.match(ui,/const applyStandard=\(\)=>\{/);assert.match(ui,/setDisabledDeps\("0"\);setUnder19\("0"\);setExtraTax\("0"\);setTaxReviewed\(false\);setConfirmed\(false\)/);assert.match(ui,/Before calculating, complete:/);assert.match(ui,/Calculate payroll & deductions/);assert.match(ui,/if\(!ready\|\|busy\)return/);assert.match(parent,/Alternative: manually enter CRA deductions/);assert.match(parent,/does not update YTD/);});

test('tax source selection and first-pay preview remove reference typing without silently assuming zero or writing history',async()=>{
 const ui=fs.readFileSync('app/admin/access-manager/AccountingPayrollShadow.tsx','utf8');
 assert.match(ui,/taxSource==="signed_forms"/);assert.match(ui,/taxSource==="electronic_forms"/);assert.match(ui,/taxSource==="other"\&\&/);
 assert.match(ui,/reference:reviewedTaxReference/);assert.match(ui,/history==="none"\?firstPayReference/);
 assert.match(ui,/setHistory\("database"\)/);assert.match(ui,/selectHistory\("none"\)/);
 assert.match(ui,/const selectHistory=.*changed\(\)/);assert.match(ui,/const changed=.*setConfirmed\(false\)/);
 const h=harness();const r=await h.post({...shadowBody,shadow:{...shadowBody.shadow,historyMode:"manual",historyReference:"Owner-attested first pay with this employer in 2026; preview only",taxProfile:reviewedTax}});
 assert.equal(r.status,200);const b=await r.json();assert.equal(b.historySource,"manual_preview");assert.equal(b.operational,null);assert.equal(b.canFinalize,false);assert.ok(b.incomeTaxCents>0);assert.equal(h.writes.length,0);
});

test('professional pay statement embeds the existing official site logo and stays one page',async()=>{const h=harness();const r=await h.post(payload);const doc=await pdf.PDFDocument.load(await r.arrayBuffer());assert.equal(doc.getPageCount(),1);assert.equal(doc.getTitle(),'Linkoteq | Pay statement draft');assert.ok(doc.getPage(0).node.Resources().lookup(pdf.PDFName.of('XObject')).keys().length>0);assert.equal(h.writes.length,0);});

test('manager approval is mandatory for every payroll route; twice-monthly is never silently monthly',async()=>{for(const options of [{managerApproved:false},{semi:true}]){const h=harness(options);assert.equal((await h.post(payload)).status,409);assert.equal(h.writes.length,0);}});
test('saved profile is applied server-side, not from browser and only for scheduled payday',async()=>{const h=harness();const b={...shadowBody,useSavedProfile:true,payDate:'2026-12-01',shadow:{...shadowBody.shadow,cppStatus:'exempt',eiStatus:'exempt',taxProfile:{reviewed:false}}};const r=await h.post(b);assert.equal(r.status,200);assert.ok((await r.json()).incomeTaxCents>0);assert.equal(h.writes.length,0);assert.equal((await h.post({...b,payDate:'2026-12-02'})).status,409);});
