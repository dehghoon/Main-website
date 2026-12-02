import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const c={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/command-center/employee-permissions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,c);
test('approved employee permission readback isolates employees and uses authoritative labeling grants',()=>{
 const select=c.exports.employeePermissionSelection;
 const requests=[{user_id:'a',permissions:['blog.edit','labeling.upload']},{user_id:'b',permissions:['blog.publish']}];
 const labels=[{user_id:'a',permissions:['labeling.workspace']},{user_id:'b',permissions:['labeling.submit']}];
 assert.deepEqual(Array.from(select('a',requests,labels)),['blog.edit','labeling.workspace']);
 assert.deepEqual(Array.from(select('b',requests,labels)),['blog.publish','labeling.submit']);
 assert.deepEqual(Array.from(select('unknown',requests,labels)),[]);
 assert.equal(c.exports.employeePermissionEndpoint('labeling.annotate'),'/api/admin/access-manager/labeling');
 assert.equal(c.exports.employeePermissionEndpoint('engineering_tools_internal'),'/api/admin/access-manager/permissions');
});
test('all ten existing Command Center sections remain and tool search is absent',()=>{
 const page=fs.readFileSync('app/admin/access-manager/page.tsx','utf8');
 for(const label of ['Operations','Owner Approval Inbox','Structural Core','Customer Discovery','Employees','Timesheet','Weblog','Beta Access','Starter & Pro & Company','Pro Rewards'])assert.ok(page.includes(`"${label}"`),label);
 assert.ok(!fs.readFileSync('app/admin/access-manager/OperationsWorkspace.tsx','utf8').includes('toolSearch'));
});
