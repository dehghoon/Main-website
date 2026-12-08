import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness({authorization='Bearer owner',role='manager',url='https://xssiwlwlsyxrwdbninqe.supabase.co',profileError=false,entryError=false,roleError=false,incomplete=false}={}){
 const calls=[];
 const profiles=[{id:'p1',full_name:'Example',email:'example@example.test',role:'manager'}];
 const supabase={
  rpc:async name=>{calls.push(name);return {data:role,error:roleError?{}:null};},
  from:table=>{calls.push(table);return {select:(columns,options)=>{
   calls.push({columns,options});
   if(table==='time_entries')return Promise.resolve({count:7,error:entryError?{}:null});
   const chain={order:()=>chain,limit:async()=>({data:profiles,count:incomplete?2:1,error:profileError?{}:null})};return chain;
  }};}
 };
 const auth={requireAuthenticatedUser:async token=>{if(token!=='Bearer owner'&&token!=='Bearer employee'&&token!=='Bearer unconfirmed')throw Error('authentication_required');return {supabase,user:{email:token==='Bearer employee'?'employee@example.test':'dehghani.pmp@gmail.com',email_confirmed_at:token==='Bearer unconfirmed'?null:'2026-01-01'}};}};
 const server={exports:{},Error,require:()=>auth};
 vm.runInNewContext(compile('lib/command-center/server.ts'),server);
 const ctx={exports:{},Error,Promise,process:{env:{NEXT_PUBLIC_SUPABASE_URL:url}},require:name=>name==='next/server'?{NextResponse:Response}:server.exports};
 vm.runInNewContext(compile('app/api/admin/access-manager/timesheet/route.ts'),ctx);
 return {calls,request:()=>ctx.exports.GET(new Request('https://example.test',{headers:authorization?{authorization}:{}}))};
}
test('confirmed owner with Timesheet role reads real profile columns and visible entry count without writes',async()=>{
 for(const role of ['manager','admin']){
 const h=harness({role}),r=await h.request();assert.equal(r.status,200);
 assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('vary'),'Authorization');
 const body=await r.json();assert.equal(body.profiles.length,1);assert.deepEqual(body.summary,{profileCount:1,visibleEntryCount:7});
 assert.equal(h.calls[0],'current_user_role');assert(h.calls.includes('profiles'));assert(h.calls.includes('time_entries'));
 assert.equal(h.calls.find(c=>c.columns==='id').options.head,true);
 }
});
test('anonymous, other employee and unconfirmed owner cannot query Timesheet',async()=>{
 for(const [authorization,status] of [[null,401],['Bearer employee',403],['Bearer unconfirmed',403]]){
 const h=harness({authorization});assert.equal((await h.request()).status,status);assert.equal(h.calls.length,0);
 }
});
test('wrong database, missing role, query errors and incomplete data fail closed',async()=>{
 for(const [config,status] of [[{url:'https://wrong.supabase.co'},503],[{role:'member'},403],[{roleError:true},503],[{profileError:true},503],[{entryError:true},503],[{incomplete:true},503]]){
 const h=harness(config),r=await h.request();assert.equal(r.status,status);assert.equal((await r.json()).profiles,undefined);
 if(config.url)assert.equal(h.calls.length,0);
 }
});
