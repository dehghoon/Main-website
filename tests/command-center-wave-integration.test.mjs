import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=ts.transpileModule(fs.readFileSync('app/api/admin/access-manager/accounting/wave-integration/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const actor='11111111-1111-4111-8111-111111111111',local='22222222-2222-4222-8222-222222222222';
function harness({authorized=true,duplicate=false,deny=false}={}){
 const calls=[],writes=[],exports={};
 const db={rpc:async(name,args)=>{writes.push({name,args});return {error:null}},from:()=>{const chain={select:()=>chain,eq:()=>chain,order:()=>chain,limit:async()=>({data:[],error:null})};return chain}};
 vm.runInNewContext(source,{exports,Error,AbortSignal,process:{env:{WAVE_ACCESS_TOKEN:'fixture-token'}},require:n=>n==='next/server'?{NextResponse:Response}:n.endsWith('/accounting/server')?{accountingHeaders:{'Cache-Control':'private, no-store'},requireAccountingOwner:async()=>{if(!authorized)throw Error('forbidden');return {db,user:{id:actor}}}}:{commandCenterError:()=>({status:403,error:'forbidden'})},fetch:async(url,opts)=>{
  const b=JSON.parse(opts.body);calls.push(b);
  const data=b.query.includes('LinkoteqBusiness')?{businesses:{edges:[{node:{id:'other',name:duplicate?'Linkoteq':'Other business'}},{node:{id:'target',name:'Linkoteq'}}]}}:b.query.includes('LinkoteqCapabilities')?{__schema:{mutationType:{fields:[{name:'invoiceCreate'},{name:'unknownMutation'}]}}}}:{business:{id:'target',accounts:{edges:[{node:{id:'acct1',name:'Bank'}}]},invoices:{edges:[{node:{id:'inv1',invoiceNumber:'INV-1',status:'DRAFT'}}]}}};
  return {ok:true,json:async()=>deny?{errors:[{message:'private upstream error'}]}:{data}};
 }});
 return {calls,writes,get:action=>exports.GET({headers:new Headers(),nextUrl:new URL('https://example.test/?action='+action)}),post:body=>exports.POST(new Request('https://example.test',{method:'POST',body:JSON.stringify(body)}))};
}
test('only exact unique Linkoteq business is used, and all upstream operations are read queries',async()=>{
 const h=harness(),r=await h.get('accounts'),b=await r.json();assert.equal(r.status,200);assert.equal(b.business.id,'target');assert.equal(b.records[0].name,'Bank');assert.equal(h.calls[1].variables.id,'target');assert.ok(h.calls.every(c=>c.query.startsWith('query ')));assert.equal(b.writeVerified,false);
 const invoice=await h.get('invoices');assert.equal((await invoice.json()).records[0].status,'DRAFT');
 const cap=await h.get('capabilities');assert.deepEqual((await cap.json()).availableMutationNames,['invoiceCreate']);
 assert.equal((await harness({duplicate:true}).get('accounts')).status,502);
 const denied=harness({authorized:false});assert.equal((await denied.get('accounts')).status,403);assert.equal(denied.calls.length,0);
 const rejected=await harness({deny:true}).get('accounts');assert.equal(rejected.status,502);assert.ok(!(await rejected.text()).includes('private upstream error'));
});
test('mapping must be reviewed and Wave account verified against the exact company',async()=>{
 const b={action:'save_mapping',businessId:'target',localAccountId:local,waveAccountId:'acct1',page:1,reviewed:true};
 const h=harness();assert.equal((await h.post(b)).status,201);assert.equal(h.writes[0].name,'accounting_save_wave_mapping');assert.equal(h.writes[0].args.p_business,'target');assert.ok(h.calls.every(c=>c.query.startsWith('query ')));
 for(const x of [{...b,businessId:'other'},{...b,waveAccountId:'unknown'},{...b,reviewed:false}]){const a=harness();assert.ok((await a.post(x)).status>=400);assert.equal(a.writes.length,0);}
});
