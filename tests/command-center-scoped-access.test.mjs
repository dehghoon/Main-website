import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const src = fs.readFileSync('lib/command-center/access.ts', 'utf8');
let rows = [];
let rpcError = null;
let user = { email: 'employee@example.com', email_confirmed_at: '2026-01-01', user_metadata: { role: 'owner' } };
const context = { exports: {}, require(name) {
  if(name.includes('repository-snapshot')) return { default: { tools: [], coreRepository: 'owner/core' } };
  if(name.includes('development-tools')) return { additionalDevelopmentTools: [] };
  if(name.includes('structural-labeling/server')) return { requireAuthenticatedUser: async () => ({ user, supabase: { rpc: async () => ({ data: rows, error: rpcError }) } }) };
  throw Error(name);
} };
vm.runInNewContext(ts.transpileModule(src, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, context);
const { assertScope, commandCenterAccess, requiredGithubLevel } = context.exports;
test('scope and resource isolation, cumulative levels and revocation', () => {
  const access = {owner:false,grants:[{scope:'github',resource:'owner/a',level:2},{scope:'operations',resource:'A',level:1}]};
  assert.throws(()=>assertScope(access,'github','owner/a',2),/forbidden/);
  assertScope({owner:true,grants:[]},'github','owner/a',4);
  assertScope(access,'operations','A');
  for(const args of [['github','owner/b'],['operations','B'],['github','owner/a',3],['operations','owner/a']]) assert.throws(()=>assertScope(access,...args),/forbidden/);
  access.grants=[];
  assert.throws(()=>assertScope(access,'github','owner/a'),/forbidden/);
  assert.equal(requiredGithubLevel('merge-pr'),4);
  assert.equal(requiredGithubLevel('delete-branch'),3);
  assert.throws(()=>requiredGithubLevel('arbitrary-action'),/forbidden/);
});
test('fresh database grants authorize; editable metadata and missing storage never grant access', async () => {
  rows=[]; let access=await commandCenterAccess('Bearer sample');
  assert.equal(access.owner,false);
  assert.throws(()=>assertScope(access,'github','owner/a'),/forbidden/);
  rows=[{scope:'github',resource:'owner/a',level:1}];
  access=await commandCenterAccess('Bearer sample'); assert.throws(()=>assertScope(access,'github','owner/a'),/forbidden/);
  assert.equal(access.grants.length,0);
  rpcError={message:'offline'}; await assert.rejects(commandCenterAccess('Bearer sample'),/access_storage_unavailable/); rpcError=null;
  user={email:'dehghani.pmp@gmail.com',email_confirmed_at:null}; await assert.rejects(commandCenterAccess('Bearer sample'),/forbidden/);
});

test('database grants enforce owner-only writes, self-read, atomic audit and revoked employee role', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    insert into auth.users values ('00000000-0000-0000-0000-000000000001','dehghani.pmp@gmail.com',now(),'{}'),
    ('00000000-0000-0000-0000-000000000002','employee@example.com',now(),'{"role":"employee"}'),
    ('00000000-0000-0000-0000-000000000003','other@example.com',now(),'{"role":"employee"}');`);
  await db.exec(fs.readFileSync('supabase/migrations/20261202014126_employee_scoped_command_center_access.sql','utf8'));
  const setUser = async n => db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[`00000000-0000-0000-0000-00000000000${n}`]);
  await setUser(2);
  await assert.rejects(db.query(`select public.command_center_manage_grant('employee@example.com','github','dehghoon/Main-website',4)`),/owner_required/);
  assert.equal((await db.query('select * from public.command_center_my_grants()')).rows.length,0);
  await setUser(1);
  await assert.rejects(db.query(`select public.command_center_manage_grant('employee@example.com','github','unknown/repo',4)`),/invalid_grant/);
  await assert.rejects(db.query(`select public.command_center_manage_grant('employee@example.com','operations','3D Model',4)`),/invalid_grant/);
  await db.query(`select public.command_center_manage_grant('employee@example.com','github','dehghoon/Main-website',2)`);
  assert.equal((await db.query('select count(*)::int as n from public.command_center_access_audit')).rows[0].n,1);
  await setUser(3); assert.equal((await db.query('select * from public.command_center_my_grants()')).rows.length,0);
  await setUser(2); assert.equal((await db.query('select * from public.command_center_my_grants()')).rows[0].level,2);
  await assert.rejects(db.query('select public.command_center_list_employee_grants()'),/owner_required/);
  await db.query(`update auth.users set raw_app_meta_data='{}' where email='employee@example.com'`);
  assert.equal((await db.query('select * from public.command_center_my_grants()')).rows.length,0);
  await db.query(`update auth.users set raw_app_meta_data='{"role":"employee"}' where email='employee@example.com'`);
  await setUser(1);
  await db.query(`select public.command_center_manage_grant('employee@example.com','github','dehghoon/Main-website',0)`);
  await setUser(2); assert.equal((await db.query('select * from public.command_center_my_grants()')).rows.length,0);
  await setUser(1);
  await db.query(`select public.command_center_manage_grant('employee@example.com','github','dehghoon/Main-website',2)`);
  await db.exec(fs.readFileSync('supabase/migrations/20261202040358_native_employee_github_access.sql','utf8'));
  await assert.rejects(db.query(`select public.command_center_manage_grant('employee@example.com','github','dehghoon/Main-website',2)`),/invalid_grant/);
  assert.equal((await db.query('select count(*)::int as n from public.command_center_employee_grants')).rows[0].n,0);
  await db.query(`select public.command_center_manage_grant('employee@example.com','operations','3D Model',1)`);
  await setUser(2);
  assert.equal((await db.query('select * from public.command_center_my_grants()')).rows[0].scope,'operations');
  await db.close();
});

test('native access refuses insufficient admin rights and unsupported personal roles before mutation', async () => {
  const route = fs.readFileSync('app/api/admin/access-manager/native-github/route.ts','utf8');
  let admin = false, ownerType = 'User', configured = true;
  const writes=[];
  const c={exports:{},AbortSignal, console:{info(){}}, process:{env:{LINKOTEQ_ORG_GITHUB_TOKEN:'test-placeholder'}},
    require(name){
      if(name==='next/server') return {NextResponse:{json:(body,options)=>({body,...options})}};
      if(name.includes('command-center/server')) return {requireCommandCenterOwner:async()=>({user:{id:'owner'},supabase:{rpc:async()=>({data:[{email:'employee@example.com',userId:'employee'}]})}}),commandCenterError:()=>({error:'forbidden',status:403})};
      if(name.includes('command-center/access')) return {accessRepositories:context.exports.accessRepositories};
      throw Error(name);
    },
    async fetch(url,options){if(options.method){writes.push(options.method);return {ok:true,status:201};}return {ok:true,json:async()=>({owner:{type:ownerType},permissions:{admin}})};}
  };
  vm.runInNewContext(ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,c);
  const call=body=>c.exports.POST({headers:{get:()=> 'Bearer test'},json:async()=>({email:'employee@example.com',username:'employee',repository:'Linko-teq/linkoteq-drawing-reconstruction',role:'push',confirmed:true,...body})});
  let result=await call({});assert.equal(result.body.error,'native_github_repository_admin_required');assert.equal(writes.length,0);
  result=await call({repository:'dehghoon/Main-website'});assert.equal(result.status,400);assert.equal(writes.length,0);
  admin=true;result=await call({role:'pull'});assert.equal(result.body.error,'organization_required_for_granular_roles');assert.equal(writes.length,0);
  result=await call({confirmed:false});assert.equal(result.status,400);assert.equal(writes.length,0);
  result=await call({username:'Linko-teq'});assert.equal(result.status,400);assert.equal(writes.length,0);
  ownerType='Organization';
  for(const role of ['pull','triage','push','maintain','admin','none']) {
    result=await call({role});assert.equal(result.body.state,'invitation_pending');
  }
  assert.deepEqual(writes,['PUT','PUT','PUT','PUT','PUT','DELETE']);
  c.process.env={};result=await call({});assert.equal(result.body.error,'native_github_admin_not_configured');assert.equal(writes.length,6);
});


test('native repository allowlist contains exactly the two organization tools', () => {
  assert.deepEqual(Array.from(context.exports.accessRepositories), [
    'Linko-teq/linkoteq-drawing-reconstruction', 'Linko-teq/linkoteq-structural-detection',
  ]);
});
