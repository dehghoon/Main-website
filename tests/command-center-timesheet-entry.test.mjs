import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const header=fs.readFileSync('public/design-system/linkoteq-header-v1.js','utf8');
const entry=header.match(/const timesheetEntry = ([^;]+);/)[1];
test('Timesheet entry preserves the signed-in apex or www origin and routes through the session bridge',()=>{
 for(const origin of ['https://linkoteq.com','https://www.linkoteq.com','https://wind.linkoteq.com','https://untrusted.example']){
  const target=vm.runInNewContext(entry,{base:'https://linkoteq.com',accountOrigin:'https://www.linkoteq.com',window:{location:{origin}}});
  assert.equal(target,(['https://linkoteq.com','https://www.linkoteq.com'].includes(origin)?origin:'https://www.linkoteq.com')+'/blog/login?next=timesheet');
 }
 assert.ok(header.includes('["Team Timesheet", timesheetEntry]'));
 assert.ok(!header.includes('["Team Timesheet", "https://timesheet.linkoteq.com/"]'));
});
