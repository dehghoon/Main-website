import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const ctx={exports:{},Error};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/command-center/accounting/ledger.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017}}).outputText,ctx);
const {chartOfAccounts,validateJournal,monthlySalaryGross,buildEmployeePayrollDraft}=ctx.exports;
test('account chart codes unique and covers receivables, payables, engineering income and payroll',()=>{
 const codes=chartOfAccounts.map(a=>a.code);
 assert.equal(new Set(codes).size,codes.length);
 for(const code of ['1100','2010','2100','2110','2120','2130','2140','4010','5010','5030','6100'])assert.ok(codes.includes(code));
});
test('journal validates balanced integer cents, rejects unknown accounts and invalid dates',()=>{
 const draft={date:'2026-12-01',description:'Example draft',currency:'CAD',lines:[{accountCode:'1100',debitCents:100,creditCents:0},{accountCode:'4010',debitCents:0,creditCents:100}]};
 assert.equal(validateJournal(draft).debitCents,100);
 assert.throws(()=>validateJournal({...draft,date:'2026-02-30'}));
 assert.throws(()=>validateJournal({...draft,lines:[draft.lines[0],{...draft.lines[1],creditCents:99}]}));
 assert.throws(()=>validateJournal({...draft,lines:[{...draft.lines[0],accountCode:'missing'},draft.lines[1]]}));
});
test('monthly salary uses agreed annual compensation and exact cent rounding',()=>{
 assert.equal(monthlySalaryGross(7200000),600000);
 assert.equal(monthlySalaryGross(7200000,1,2),300000);
 assert.equal(monthlySalaryGross(100),8);
 assert.throws(()=>monthlySalaryGross(-1));
});
test('payroll draft is balanced and refuses contractor or missing deduction evidence',()=>{
 const input={kind:'full_time',date:'2026-12-31',grossCents:600000,direct:true,deductions:{incomeTaxCents:90000,cppCents:30000,cpp2Cents:0,eiCents:10000,employerCppCents:30000,employerCpp2Cents:0,employerEiCents:14000,source:'CRA_PDOC',taxYear:2026,reference:'synthetic test, not actual rates'}};
 const p=buildEmployeePayrollDraft(input);
 assert.equal(p.netCents,470000);assert.equal(p.employerContributionCents,44000);
 assert.equal(validateJournal(p.journal).debitCents,644000);
 assert.throws(()=>buildEmployeePayrollDraft({...input,kind:'contractor'}));
 assert.throws(()=>buildEmployeePayrollDraft({...input,deductions:undefined}));
 assert.throws(()=>buildEmployeePayrollDraft({...input,deductions:{...input.deductions,taxYear:2025}}));
});
