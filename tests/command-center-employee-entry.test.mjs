import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const snapshot=JSON.parse(fs.readFileSync('lib/command-center/repository-snapshot.json','utf8'));
function harness(){
 let grants=[{scope:'operations',resource:'Structural Labeling',level:1},{scope:'operations',resource:'PDF to Model',level:1}],user={email:'dehghoon@gmail.com',email_confirmed_at:'2026-07-24',user_metadata:{role:'owner'}},rpcError=null;
 const auth={requireAuthenticatedUser:async authorization=>{if(authorization!=='Bearer valid')throw Error('authentication_required');return {user,supabase:{rpc:async()=>({data:grants,error:rpcError})}};}};
 const development={exports:{}};vm.runInNewContext(compile('lib/command-center/development-tools.ts'),development);
 const access={exports:{},Error,require:name=>name.includes('repository-snapshot')?{default:snapshot}:name.includes('development-tools')?development.exports:auth};vm.runInNewContext(compile('lib/command-center/access.ts'),access);
 const server={exports:{},Error,require:()=>auth};vm.runInNewContext(compile('lib/command-center/server.ts'),server);
 const load=path=>{const ctx={exports:{},Error,require:name=>name==='next/server'?{NextResponse:Response}:name.includes('command-center/access')?access.exports:name.includes('command-center/server')?server.exports:{default:snapshot}};vm.runInNewContext(compile(path),ctx);return ctx.exports;};
 const me=load('app/api/admin/access-manager/me/route.ts'),operations=load('app/api/admin/access-manager/operations/route.ts');
 return {set grants(value){grants=value;},set user(value){user=value;},set error(value){rpcError=value;},me:authorization=>me.GET(new Request('https://example.test',{headers:authorization?{authorization}:{}})),operations:()=>operations.GET(new Request('https://example.test',{headers:{authorization:'Bearer valid'}})),access};
}
test('the employee entry admits the granted sample tools and the operations response contains only those tools',async()=>{
 const h=harness(),response=await h.me('Bearer valid');assert.equal(response.status,200);assert.equal(response.headers.get('vary'),'Authorization');
 const body=await response.json();assert.equal(body.role,'employee');assert.deepEqual(body.permissions,['operations.view']);assert.deepEqual(body.tools.sort(),['PDF to Model','Structural Labeling']);
 const operation=await(await h.operations()).json();assert.equal(operation.owner,false);assert.deepEqual(operation.snapshot.tools.map(t=>t.tool).sort(),['PDF to Model','Structural Labeling']);
});
test('revoked, unknown and legacy GitHub grants cannot admit an employee; owner and unauthenticated cases stay distinct',async()=>{
 const h=harness();for(const grants of [[],[{scope:'github',resource:'dehghoon/Main-website',level:4}],[{scope:'operations',resource:'unregistered tool',level:1}]]){h.grants=grants;assert.equal((await h.me('Bearer valid')).status,403);}
 assert.equal((await h.me(null)).status,401);assert.equal((await h.me('Bearer invalid')).status,401);
 h.user={email:'dehghani.pmp@gmail.com',email_confirmed_at:'2026-01-01'};const owner=await(await h.me('Bearer valid')).json();assert.equal(owner.role,'owner');assert.deepEqual(owner.permissions,['access_manager.manage']);assert(owner.tools.length>2);
 h.user={email:'dehghani.pmp@gmail.com',email_confirmed_at:null};assert.equal((await h.me('Bearer valid')).status,403);
});
test('a trusted role revocation or unavailable grant store fails closed without granting owner access',async()=>{
 const h=harness();h.grants=[];assert.equal((await h.me('Bearer valid')).status,403);
 h.error={message:'database offline'};assert.equal((await h.me('Bearer valid')).status,503);
});
function renderEntry(owner){let index=0;const initial=['en','Operations','allowed','valid',owner];const stub=name=>({default:props=>React.createElement('section',{'data-panel':name,'data-employee':props.employee?'true':undefined},name)});
 const ctx={exports:{},require:name=>name==='react'?{useState:v=>[index<initial.length?initial[index++]:v,()=>{}],useEffect:()=>{},useLayoutEffect:()=>{},useRef:value=>({current:value})}:name==='react/jsx-runtime'?require(name):name.includes('tool-access/catalog')?{ENGINEERING_TOOLS:[]}:name==='@supabase/supabase-js'?{createClient(){}}:name.includes('operations.module.css')?{default:{}}:stub(name)};
 vm.runInNewContext(compile('app/admin/access-manager/page.tsx'),ctx);return renderToStaticMarkup(ctx.exports.default());
}
test('employee page mounts the scoped workspace while owner retains every management section',()=>{
 const employee=renderEntry(false);assert(employee.includes('data-employee="true"'));assert(!employee.includes('Owner Approval Inbox'));assert(!employee.includes('Customer Discovery'));assert(!employee.includes('EmployeeScopedAccess'));
 const owner=renderEntry(true);for(const section of ['Operations','Owner Approval Inbox','Structural Core','Customer Discovery','Accounting','Timesheet','Weblog','Beta Access','Starter &amp; Pro &amp; Company','Pro Rewards'])assert(owner.includes(section),section);assert(!owner.includes('>Employees</button>'));
});
