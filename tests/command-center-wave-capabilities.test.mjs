import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const businessId='QnVzaW5lc3M6OTZkMzliYjYtNTQ1OC00YTA2LWIyNWYtNWFmOTdiYzAxM2M5';
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ex={};new Function('require','exports',compile('lib/command-center/accounting/wave-capabilities.ts'))(n=>{assert.equal(n,'./wave');return {LINKOTEQ_WAVE_BUSINESS_ID:businessId,waveRequest:()=>{throw Error('real network forbidden in tests')}}},ex);
const input=(name)=>({kind:'INPUT_OBJECT',name});
test('Wave capability probe traverses authenticated schema without executing mutations',async()=>{
 const calls=[];
 const result=await ex.inspectWaveAccountingCapabilities(async(q,v)=>{
  calls.push([q,v]);assert.match(q,/^query /);assert.doesNotMatch(q,/^mutation /);
  if(!v)return {business:{id:businessId,name:'Linkoteq'},__schema:{mutationType:{fields:[{name:'invoiceCreate',args:[]},{name:'moneyTransactionCreate',args:[{name:'input',type:input('MoneyInput')}]},{name:'journalEntryCreate',args:[]}]}}};
  if(v.id)return {business:{id:businessId,name:'Linkoteq',isClassicAccounting:false}};
  return {__type:{name:v.name,kind:'INPUT_OBJECT',inputFields:v.name==='MoneyInput'?[{name:'anchor',type:input('AnchorInput')}]:[]}};
 });
 assert.equal(result.verification,'SCHEMA_ONLY_NOT_WRITE_TEST');assert.equal(result.financialWrites,0);assert.equal(result.moneyTransactionCreatePresent,true);assert.deepEqual(result.journalCandidates,['journalEntryCreate']);assert.equal(result.inputTypes.length,2);assert.equal(calls.length,4);assert.equal(result.isClassicAccounting,false);
});
test('Wave capability probe refuses wrong business and missing introspection',async()=>{
 await assert.rejects(ex.inspectWaveAccountingCapabilities(async()=>({business:{id:'other',name:'Personal'}})),/wave_business_mismatch/);
 await assert.rejects(ex.inspectWaveAccountingCapabilities(async()=>({business:{id:businessId,name:'Linkoteq'}})),/wave_schema_unavailable/);
});
