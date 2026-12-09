import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const migration=fs.readFileSync('supabase/migrations/20261209130000_linkoteq_wave_invoice_drafts.sql','utf8');
const owner='00000000-0000-4000-8000-000000000001';
const key='00000000-0000-4000-8000-000000000002';
const nextKey='00000000-0000-4000-8000-000000000003';
test('isolated SQL: Wave draft migration, RLS, duplicate keys, lifecycle and guarded transfer claim',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('${owner}');`);
 await db.exec(migration);
 const table='public.accounting_wave_invoice_drafts';
 const insert=(k,n)=>db.query('insert into '+table+'(created_by,request_key,payload,wave_invoice_number) values($1,$2,$3::jsonb,$4) returning id,status',[owner,k,'{"amountCents":100}',n]);
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(db.query('select * from '+table));
  await assert.rejects(insert(key,'LT-TEST'));
  await db.exec('reset role');
 }
 await db.exec('set role service_role');
 const first=(await insert(key,'LT-TEST')).rows[0];
 assert.equal(first.status,'draft');
 await assert.rejects(insert(key,'LT-OTHER'));
 await assert.rejects(insert(nextKey,'LT-TEST'));
 await assert.rejects(db.query('update '+table+" set status='paid' where id=$1",[first.id]));
 await db.query('update '+table+" set status='approved' where id=$1 and status='draft'",[first.id]);
 const claim=()=>db.query('update '+table+" set status='sending' where id=$1 and status='approved' returning id",[first.id]);
 assert.equal((await claim()).rows.length,1);
 assert.equal((await claim()).rows.length,0);
 await db.query('update '+table+" set status='uncertain' where id=$1 and status='sending'",[first.id]);
 assert.equal((await claim()).rows.length,0);
 }finally{await db.close()}
});
