import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),worker=id(2),other=id(3),hash='a'.repeat(64),path='payroll-opening/'+worker+'/2026/'+hash+'.pdf';
const zero={grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0,incomeTaxCents:0};
const event={id:id(4),workerId:worker,year:2026,key:'opening:2026',sourceHash:hash,payDate:'2026-01-01',kind:'OPENING',periodKey:null,reversalOf:null,payCount:0,amounts:zero};
test('opening-only import requires private PDF, owner attestation, immutable replay; generic pay append stays denied',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create table auth.users(id uuid primary key);create table public.accounting_role_grants(user_id uuid,role text);create table public.payroll_workers(id uuid primary key,classification_reviewed boolean,employment_kind text,province_of_employment text);create table public.accounting_audit_events(actor_id uuid,action text,target_type text,target_id uuid);create table storage.buckets(id text primary key,public boolean);create table storage.objects(bucket_id text,name text);
 insert into auth.users values ('${actor}'),('${other}');insert into public.accounting_role_grants values ('${actor}','owner');insert into public.payroll_workers values ('${worker}',true,'full_time','ON');insert into storage.buckets values ('linkoteq-accounting-receipts',false);`);
 await db.exec(fs.readFileSync('supabase/migrations/20261209175929_linkoteq_payroll_ytd_readonly.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261209191348_linkoteq_payroll_opening_evidence.sql','utf8'));
 const imp=async(e=event,p=path,a=actor,ref='Reviewed synthetic declaration')=>(await db.query('select public.accounting_import_payroll_opening($1,$2,2026,$3::date,$4,$5,$6::jsonb) as r',[a,worker,'2026-12-31',ref,p,JSON.stringify(e)])).rows[0].r;
 await db.exec('set role authenticated');await assert.rejects(imp(),/permission denied/);await db.exec('reset role;set role service_role');
 await assert.rejects(imp(event,path,other),/forbidden/);await assert.rejects(imp(),/opening_evidence_missing/);await db.exec('reset role');
 await db.query('insert into storage.objects values ($1,$2)',['linkoteq-accounting-receipts',path]);await db.exec('set role service_role');
 await assert.rejects(imp({...event,kind:'PAY'}),/invalid_opening/);await assert.rejects(imp({...event,amounts:{...zero,cppCents:423046,employerCppCents:423046}}),/invalid_opening_caps/);
 await assert.rejects(imp({...event,amounts:{...zero,grossCents:1}}),/invalid_opening/);
 const a=await imp();assert.equal(a.replayed,false);assert.equal(a.event.sequence,1);assert.equal((await imp()).replayed,true);
 await assert.rejects(imp(event,path,actor,'Changed reference'),/opening_conflict/);
 await assert.rejects(imp({...event,payCount:1,amounts:{...zero,grossCents:10}}),/idempotency_conflict/);
 await assert.rejects(db.query('select * from linkoteq_payroll_private.opening_evidence'),/permission denied/);
 await assert.rejects(db.query('select public.accounting_append_payroll_ytd($1,$2,2026,1,$3::jsonb)',[actor,worker,JSON.stringify(event)]),/permission denied/);
 await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from linkoteq_payroll_private.ytd_events')).rows[0].n,1);assert.equal((await db.query('select count(*)::int as n from linkoteq_payroll_private.opening_evidence')).rows[0].n,1);assert.equal((await db.query('select count(*)::int as n from public.accounting_audit_events')).rows[0].n,1);
 }finally{await db.close()}
});
