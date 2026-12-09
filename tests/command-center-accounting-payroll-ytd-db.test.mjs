import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const sql=fs.readFileSync('docs/sql/accounting_payroll_ytd_staged.sql','utf8');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),other=id(2),worker=id(3),worker2=id(4);
const zero={grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0,incomeTaxCents:0};
const opening={id:id(10),workerId:worker,year:2026,key:'opening',sourceHash:'a'.repeat(64),payDate:'2026-01-01',kind:'OPENING',periodKey:null,reversalOf:null,payCount:0,amounts:zero};
const pay={...opening,id:id(11),key:'pay-1',sourceHash:'b'.repeat(64),kind:'PAY',payCount:1,periodKey:'2026-01',payDate:'2026-01-31',amounts:{...zero,grossCents:600000,pensionableCents:600000,insurableCents:600000,cppCents:33965,employerCppCents:33965,eiCents:9780,employerEiCents:13692,incomeTaxCents:97514}};
test('staged Postgres YTD storage enforces owner, private grants, CAS, append-only and exact reversal',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create table public.accounting_role_grants(user_id uuid,role text);create table public.payroll_workers(id uuid primary key,classification_reviewed boolean,employment_kind text,province_of_employment text);
 insert into auth.users values ('${owner}'),('${other}');insert into public.accounting_role_grants values ('${owner}','owner');insert into public.payroll_workers values ('${worker}',true,'full_time','ON'),('${worker2}',true,'contractor','ON');`);
 await db.exec(sql);
 const append=async(e,v,actor=owner,w=worker)=> (await db.query('select public.accounting_append_payroll_ytd($1,$2,2026,$3,$4::jsonb) as result',[actor,w,v,JSON.stringify(e)])).rows[0].result;
 const read=async(actor=owner,w=worker)=>(await db.query('select public.accounting_read_payroll_ytd($1,$2,2026) as result',[actor,w])).rows[0].result;
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(read(),/permission denied/);await assert.rejects(append(opening,0),/permission denied/);await db.exec('reset role');
 }
 await db.exec('set role service_role');
 await assert.rejects(db.query('select * from linkoteq_payroll_private.ytd_events'),/permission denied/);
 await assert.rejects(read(other),/forbidden/);await assert.rejects(read(owner,worker2),/invalid_worker_year/);
 assert.deepEqual(await read(),[]);
 await assert.rejects(append(pay,0),/duplicate_or_out_of_order/);
 const o=await append(opening,0);assert.equal(o.event.sequence,1);
 assert.equal((await append(opening,0)).replayed,true);
 await assert.rejects(append({...opening,sourceHash:'d'.repeat(64)},0),/idempotency_conflict/);
 await assert.rejects(append(pay,0),/stale_ytd_version/);
 await assert.rejects(append({...pay,amounts:{...pay.amounts,cppCents:-1}},1),/invalid_money/);
 assert.equal((await append(pay,1)).event.sequence,2);
 await assert.rejects(append({...pay,id:id(12),key:'duplicate'},2),/duplicate_or_out_of_order/);
 const p2={...pay,id:id(13),key:'pay-2',periodKey:'2026-02',payDate:'2026-02-28'};await append(p2,2);
 const reverse={...pay,id:id(14),key:'reverse-1',kind:'REVERSAL',reversalOf:pay.id};
 await assert.rejects(append(reverse,3),/invalid_reversal/);
 const reverse2={...p2,id:id(15),key:'reverse-2',kind:'REVERSAL',reversalOf:p2.id};
 await assert.rejects(append({...reverse2,amounts:{...p2.amounts,grossCents:600001}},3),/invalid_reversal/);
 assert.equal((await append(reverse2,3)).event.sequence,4);
 await assert.rejects(append({...reverse2,id:id(16),key:'double-reversal'},4),/invalid_reversal/);
 assert.equal((await append(reverse,4)).event.sequence,5);
 assert.equal((await append({...pay,id:id(17),key:'corrected'},5)).event.sequence,6);
 assert.equal((await read()).length,6);
 await assert.rejects(db.exec('delete from linkoteq_payroll_private.ytd_events'),/permission denied/);
 await db.exec('reset role');
 const rows=(await db.query('select recorded_by,sequence from linkoteq_payroll_private.ytd_events order by sequence')).rows;
 assert.equal(rows.length,6);assert.ok(rows.every(r=>r.recorded_by===owner));
 }finally{await db.close()}
});

test('deployed migration permits only service read; append RPCs are disabled even for service_role',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create table public.accounting_role_grants(user_id uuid,role text);create table public.payroll_workers(id uuid primary key,classification_reviewed boolean,employment_kind text,province_of_employment text);
 insert into auth.users values ('${owner}');insert into public.accounting_role_grants values ('${owner}','owner');insert into public.payroll_workers values ('${worker}',true,'full_time','ON');`);
 await db.exec(fs.readFileSync('supabase/migrations/20261209175929_linkoteq_payroll_ytd_readonly.sql','utf8'));
 await db.exec('set role service_role');
 const r=await db.query('select public.accounting_read_payroll_ytd($1,$2,2026) as data',[owner,worker]);assert.deepEqual(r.rows[0].data,[]);
 for(const name of ['public.accounting_append_payroll_ytd','linkoteq_payroll_private.append_history'])await assert.rejects(db.query('select '+name+'($1,$2,2026,0,$3::jsonb)',[owner,worker,JSON.stringify(opening)]),/permission denied/);
 await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from linkoteq_payroll_private.ytd_events')).rows[0].n,0);
 }finally{await db.close()}
});
