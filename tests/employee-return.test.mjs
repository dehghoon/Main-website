import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const c={exports:{},URL};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/employee-return.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,c);
const {safeEmployeeReturn:safe,resolveEmployeeReturn:resolve}=c.exports;
test('employee sign in preserves path, query and fragment with safe same-site fallback',()=>{
 const target='/learning?topic=steel#resources-workspace';
 assert.equal(resolve(target,'','https://www.linkoteq.com'),target);
 assert.equal(resolve(null,'https://www.linkoteq.com/tools/wood-design?tab=loads','https://www.linkoteq.com'),'/tools/wood-design?tab=loads');
 assert.equal(resolve(null,'https://evil.example/blog','https://www.linkoteq.com'),'/');
 for(const bad of ['//evil.example','https://evil.example','/\\evil.example','/\nevil.example'])assert.equal(safe(bad),null);
 assert.equal(resolve('/blog/login?returnTo=x','','https://www.linkoteq.com'),'/');
 assert.equal(resolve(null,'','https://www.linkoteq.com'),'/');
});
test('shared header builds the employee return path at click time',()=>{
 const source=fs.readFileSync('public/design-system/linkoteq-header-v1.js','utf8');
 assert.ok(source.includes('loginTarget.searchParams.set("returnTo",location.pathname+location.search+location.hash)'));
 assert.ok(!fs.readFileSync('app/blog/login/page.tsx','utf8').includes('"/blog/dashboard"'));
});
