import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);

function harness(){
 const effects=[],values=[],changes=[],requests=[];
 let index=0,listener,disposed=false;
 const session=(id='owner',token='valid')=>({user:{id},access_token:token});
 const client={auth:{onAuthStateChange(fn){listener=fn;return {data:{subscription:{unsubscribe(){disposed=true;}}}};},getSession:async()=>({data:{session:session()}})}};
 const code=ts.transpileModule(fs.readFileSync('app/admin/access-manager/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const ctx={exports:{},process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.test',NEXT_PUBLIC_SUPABASE_ANON_KEY:'public'}},fetch:(url,options)=>new Promise(resolve=>requests.push({url,options,resolve})),require:name=>name==='react'?{useState(value){const slot=index++;values[slot]=value;return [value,next=>{values[slot]=next;changes.push({slot,value:next});}];},useRef(value){return {current:value};},useLayoutEffect(){},useEffect(fn){effects.push(fn);}}:name==='react/jsx-runtime'?require(name):name==='@supabase/supabase-js'?{createClient:()=>client}:name.includes('tool-access/catalog')?{ENGINEERING_TOOLS:[]}:{default:()=>null}};
 vm.runInNewContext(code,ctx);ctx.exports.default();const cleanup=effects[1]();
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const respond=async(status=200,role='owner',request=requests.at(-1))=>{request.resolve({status,ok:status===200,json:async()=>({role})});await settle();};
 return {session,values,changes,requests,settle,respond,cleanup,emit:(event,value)=>listener(event,value),get disposed(){return disposed;}};
}

test('returning from mobile file selection preserves the mounted workspace while rechecking access',async()=>{
 const h=harness();await h.settle();await h.respond();assert.equal(h.values[2],'allowed');h.changes.length=0;
 h.emit('SIGNED_IN',h.session());assert.equal(h.values[2],'allowed');assert.equal(h.values[3],'valid');assert.equal(h.values[4],true);assert.equal(h.requests.length,2);
 assert(!h.changes.some(change=>change.slot===2&&change.value!=='allowed'));
 await h.respond();assert.equal(h.values[2],'allowed');
 h.emit('TOKEN_REFRESHED',h.session('owner','renewed'));assert.equal(h.values[2],'allowed');await h.respond();assert.equal(h.values[3],'renewed');
});

test('revalidation fails closed on revoked access, errors, user switch and sign-out',async()=>{
 for(const status of [401,403,503]){
  const h=harness();await h.settle();await h.respond();h.emit('SIGNED_IN',h.session());await h.respond(status);
  assert.equal(h.values[2],status===503?'error':'denied');assert.equal(h.values[3],'');assert.equal(h.values[4],false);
 }
 const h=harness();await h.settle();await h.respond();h.emit('SIGNED_IN',h.session('different','other'));
 assert.equal(h.values[2],'loading');assert.equal(h.values[3],'');assert.equal(h.values[4],false);
 await h.respond(200,'employee');assert.equal(h.values[4],false);
 h.emit('SIGNED_OUT',null);assert.equal(h.values[2],'denied');assert.equal(h.values[3],'');
});

test('a pending successful recheck cannot restore access after sign-out or unmount',async()=>{
 const h=harness();await h.settle();await h.respond();h.emit('SIGNED_IN',h.session());const pending=h.requests.at(-1);
 h.emit('SIGNED_OUT',null);await h.respond(200,'owner',pending);assert.equal(h.values[2],'denied');assert.equal(h.values[3],'');
 h.emit('SIGNED_IN',h.session());const last=h.requests.at(-1);h.cleanup();const before=h.changes.length;
 await h.respond(200,'owner',last);assert.equal(h.changes.length,before);assert(h.disposed);
});
