// Explicitly invoked independent acceptance check. No PDOC access or generation.
// The operator supplies anonymized actual CRA results and their unchanged PDF bytes.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import ts from 'typescript';
const root=process.cwd(),dir=process.argv[2];
if(!dir){console.error('Usage: node scripts/validate-payroll-pdoc.mjs <private-evidence-directory>');process.exit(2)}
const manifest=JSON.parse(fs.readFileSync(path.join(root,'contracts/command-center/payroll-pdoc-validation-v1.json'),'utf8'));
const loadCache=new Map(),req=createRequire(import.meta.url);
function load(name){
 if(loadCache.has(name))return loadCache.get(name);
 const exports={};loadCache.set(name,exports);
 const source=fs.readFileSync(path.join(root,'lib/command-center/accounting/payroll-engine',name+'.ts'),'utf8');
 new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n.startsWith('./')?load(n.slice(2)):req(n),exports);return exports;
}
const compare=load('pdoc-compare').compareRegularFixture;
let failures=0;const seen=new Set(),coverage=new Set(),hashes=new Set();
for(const f of manifest.fixtures){
 try{
  if(!f||f.verification!=='INDEPENDENT_PDOC_CAPTURE'||f.syntheticInputs!==true||f.engineKind!=='regular'||typeof f.captureDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(f.captureDate)||f.source!==manifest.source||typeof f.evidenceFile!=='string'||!/^[A-Za-z0-9_-]+\.pdf$/.test(f.evidenceFile)||!(/^[0-9a-f]{64}$/).test(f.evidenceSha256)||seen.has(f.id)||hashes.has(f.evidenceSha256))throw Error('invalid_or_unsupported_fixture_provenance');
  const bytes=fs.readFileSync(path.join(dir,f.evidenceFile));
  if(bytes.subarray(0,5).toString()!=='%PDF-'||createHash('sha256').update(bytes).digest('hex')!==f.evidenceSha256)throw Error('evidence_hash_mismatch');
  if(f.caseFamilies.some(x=>!manifest.requiredCaseFamilies.includes(x)||['bonus_retro','midyear_employment'].includes(x)))throw Error('unsupported_case_family');
  seen.add(f.id);hashes.add(f.evidenceSha256);
  const r=compare(f);
  if(!r.matched){failures++;console.error(JSON.stringify(r));continue;}
  for(const family of f.caseFamilies)coverage.add(f.edition+':'+family);
  console.log('MATCH '+f.id+' (evidence bytes checked; source content requires human review)');
 }catch(e){failures++;console.error((f?.id??'unknown')+': '+(e instanceof Error?e.message:'fixture_error'));}
}
const missing=manifest.requiredEditions.flatMap(e=>manifest.requiredCaseFamilies.map(f=>e+':'+f)).filter(k=>!coverage.has(k));
if(missing.length){console.error('Missing verified coverage: '+missing.join(', '));failures+=missing.length;}
console.log(JSON.stringify({fixtures:manifest.fixtures.length,matchedCoverage:coverage.size,failures,canFinalize:false,manualProvenanceReviewRequired:true}));
if(failures)process.exitCode=1;
