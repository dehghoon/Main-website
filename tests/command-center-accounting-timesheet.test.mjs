import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const code=ts.transpileModule(fs.readFileSync('app/api/admin/access-manager/timesheet/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness({auth='owner',role='manager',url='https://xssiwlwlsyxrwdbninqe.supabase.co',error=false,partial=false,invalid=false}={}){
 const calls=[];
 const profiles=[{id:'u1',full_name:'A',email:'a@example.test',role:'employee'},{id:'u2',full_name:'B',email:'b@example.test',role:'employee'}];
 const entries=[{id:'e1',user_id:'u1',work_date:'2026-11-01',duration_minutes:90},{id:'e2',user_id:invalid?'missing':'u1',work_date:'2026-11-02',duration_minutes:30},{id:'e3',user_id:'u2',work_date:'2026-12-01',duration_minutes:75}];
 const supabase={rpc:async()=>{calls.push('role');return {data:role,error:null}},from:table=>{calls.push(table);return {select:()=>{const data=table==='profiles'?profiles:entries;const chain={order:()=>chain,limit:async()=>({data,count:partial?data.length+1:data.length,error:error?{}:null})};return chain}}}};
 const ctx={exports:{},Error,Promise,process:{env:{NEXT_PUBLIC_SUPABASE_URL:url}},require:name=>name==='next/server'?{NextResponse:Response}:{requireCommandCenterOwner:async()=>{if(auth!=='owner')throw Error(auth==='anonymous'?'authentication_required':'forbidden');return {supabase}},commandCenterError:e=>({error:e.message,status:e.message==='authentication_required'?401:e.message==='forbidden'?403:503})}};
 vm.runInNewContext(code,ctx);
 return {calls,run:()=>ctx.exports.GET(new Request('https://example.test'))};
}
test('owner reads actual minutes and per-person grouping without calling mutation APIs',async()=>{
 const h=harness(),r=await h.run(),b=await r.json();
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(b.summary,{profileCount:2,visibleEntryCount:3,loggedMinutes:195,peopleWithEntries:2,approvalStatus:'not_available'});
 assert.deepEqual(b.people.map(p=>[p.userId,p.minutes,p.entryCount]),[['u1',120,2],['u2',75,1]]);
 assert.equal(b.entries.length,3);assert.equal(b.entries[0].description,undefined);
 assert.equal(h.calls[0],'role');
});
test('reject nonowners, wrong project, non-manager role, missing or inconsistent data',async()=>{
 for(const [options,status] of [[{auth:'anonymous'},401],[{auth:'employee'},403],[{url:'https://wrong.supabase.co'},503],[{role:'employee'},403],[{error:true},503],[{partial:true},503],[{invalid:true},503]]){
  const h=harness(options),r=await h.run();assert.equal(r.status,status);assert.equal((await r.json()).entries,undefined);
  if(options.auth||options.url)assert.equal(h.calls.length,0);
 }
});
test('Accounting uses real Timesheet API and labels unapproved time rather than payroll',()=>{
 const c=fs.readFileSync('app/admin/access-manager/AccountingTimesheet.tsx','utf8');
 assert.match(c,/\/api\/admin\/access-manager\/timesheet/);assert.match(c,/not payable hours/);
 const nav=fs.readFileSync('app/admin/access-manager/AccountingWaveProbe.tsx','utf8');
 for(const name of ['Overview','Documents','Timesheet Costing','Subscriptions','Hardware and Assets','Invoices','Wave Sync','Reports','Settings'])assert.ok(nav.includes(name));
});
