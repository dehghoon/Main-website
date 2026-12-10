// Initial Linkoteq internal chart template. No database or Wave writes.
export type AccountKind = "asset"|"liability"|"equity"|"revenue"|"expense";
export type Account = {code:string;name:string;kind:AccountKind;group:string};
const groups: [AccountKind,string,[string,string][]][] = [
 ["asset","Current assets",[["1010","Bank CAD"],["1020","Bank USD"],["1030","Cash"],["1100","Accounts receivable"],["1110","Allowance for doubtful accounts"],["1120","Unbilled receivables"],["1200","GST/HST recoverable"],["1300","Prepaid expenses"],["1400","Employee advances"]]],
 ["asset","Capital assets",[["1510","Computer and engineering equipment"],["1520","Office furniture and equipment"],["1530","Capitalized software"],["1590","Accumulated depreciation"]]],
 ["liability","Current liabilities",[["2010","Accounts payable"],["2020","Credit card payable"],["2030","Accrued expenses"],["2100","Net wages payable"],["2110","CPP payable"],["2120","CPP2 payable"],["2130","EI payable"],["2140","Income tax withheld payable"],["2150","Vacation pay payable"],["2160","Ontario employer health tax payable"],["2170","WSIB payable"],["2180","Other payroll deductions payable"],["2200","GST/HST collected payable"],["2210","Corporate income tax payable"],["2300","Deferred subscription revenue"],["2310","Customer deposits"]]],
 ["liability","Long-term liabilities",[["2500","Loans payable"],["2510","Shareholder loans payable"]]],
 ["equity","Equity",[["3100","Share capital"],["3200","Retained earnings"],["3300","Dividends declared"]]],
 ["revenue","Operating revenue",[["4010","Structural engineering services"],["4020","Design and modelling services"],["4030","Engineering software subscriptions"],["4040","Software licences and imports"],["4050","Training and technical support"],["4060","Consulting and customization"],["4090","Sales discounts and returns"]]],
 ["expense","Direct project costs",[["5010","Direct employee wages"],["5020","Direct employer payroll contributions"],["5030","Subcontract engineering services"],["5040","Project cloud and computing"],["5050","Project travel and field expenses"],["5060","Direct software and equipment rental"]]],
 ["expense","Operating expenses",[["6010","Administrative and development wages"],["6020","Employer CPP and CPP2"],["6030","Employer EI"],["6040","Vacation pay expense"],["6050","Employer health tax and WSIB"],["6060","Employee benefits"],["6100","Software and SaaS subscriptions"],["6110","Hosting and cloud services"],["6120","AI and API usage"],["6130","Marketing and advertising"],["6140","Professional fees"],["6150","Insurance"],["6160","Office and supplies"],["6170","Rent and utilities"],["6180","Telecommunications"],["6190","Training and professional dues"],["6200","Travel and meals"],["6210","Bank and payment processing fees"],["6220","Depreciation and amortization"],["6230","Repairs and maintenance"],["6240","Bad debt expense"]]],
 ["revenue","Other income",[["7010","Interest income"],["7020","Foreign exchange gains"]]],
 ["expense","Other expense and tax",[["7110","Interest expense"],["7120","Foreign exchange losses"],["8010","Corporate income tax expense"]]],
];
export const chartOfAccounts: readonly Account[] = groups.flatMap(([kind,group,accounts])=>accounts.map(([code,name])=>({code,name,kind,group})));
export type JournalLine={accountCode:string;debitCents:number;creditCents:number;projectId?:string;memo?:string};
export type JournalDraft={date:string;description:string;currency:"CAD"|"USD";lines:JournalLine[]};
const known=new Set(chartOfAccounts.map(a=>a.code));
export function validateJournal(draft:JournalDraft):{debitCents:number;creditCents:number}{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)||!draft.description.trim()||!["CAD","USD"].includes(draft.currency)||draft.lines.length<2)throw Error("invalid_journal");
 const date=new Date(draft.date+"T00:00:00Z");
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==draft.date)throw Error("invalid_date");
 let debitCents=0,creditCents=0;
 for(const line of draft.lines){
  if(!known.has(line.accountCode)||!Number.isSafeInteger(line.debitCents)||!Number.isSafeInteger(line.creditCents)||line.debitCents<0||line.creditCents<0||((line.debitCents>0)===(line.creditCents>0)))throw Error("invalid_line");
  debitCents+=line.debitCents;creditCents+=line.creditCents;
 }
 if(!Number.isSafeInteger(debitCents)||!Number.isSafeInteger(creditCents)||debitCents!==creditCents||debitCents===0)throw Error("unbalanced_journal");
 return {debitCents,creditCents};
}
export type EmploymentKind="full_time"|"part_time"|"contractor";
// Monthly salary is contractual; hours are separate project allocation evidence.
// No automatic tax estimate: official CRA calculation inputs must be verified.
export function monthlySalaryGross(annualSalaryCents:number,paidFractionNumerator=1,paidFractionDenominator=1){
 if(![annualSalaryCents,paidFractionNumerator,paidFractionDenominator].every(Number.isSafeInteger)||annualSalaryCents<0||paidFractionNumerator<0||paidFractionDenominator<=0||paidFractionNumerator>paidFractionDenominator)throw Error("invalid_salary");
 const result=(BigInt(annualSalaryCents)*BigInt(paidFractionNumerator)*BigInt(2)+BigInt(12)*BigInt(paidFractionDenominator))/(BigInt(24)*BigInt(paidFractionDenominator));
 if(result>BigInt(Number.MAX_SAFE_INTEGER))throw Error("salary_overflow");
 return Number(result);
}
export type VerifiedDeductions={incomeTaxCents:number;cppCents:number;cpp2Cents:number;eiCents:number;employerCppCents:number;employerCpp2Cents:number;employerEiCents:number;source:"CRA_PDOC"|"verified_payroll_provider"|"LINKOTEQ_REVIEWED_ENGINE";taxYear:number;reference:string};
export function buildEmployeePayrollDraft(input:{kind:EmploymentKind;grossCents:number;date:string;deductions:VerifiedDeductions;direct:boolean}){
 if(input.kind!=="full_time"&&input.kind!=="part_time")throw Error("contractors_require_vendor_invoice");
 const d=input.deductions,gross=input.grossCents;
 if(!d||!["CRA_PDOC","verified_payroll_provider","LINKOTEQ_REVIEWED_ENGINE"].includes(d.source)||!d.reference.trim()||d.taxYear!==Number(input.date.slice(0,4)))throw Error("verified_deductions_required");
 const amounts=[gross,d.incomeTaxCents,d.cppCents,d.cpp2Cents,d.eiCents,d.employerCppCents,d.employerCpp2Cents,d.employerEiCents];
 if(!amounts.every(n=>Number.isSafeInteger(n)&&n>=0)||gross<=0)throw Error("invalid_payroll_amount");
 const net=gross-d.incomeTaxCents-d.cppCents-d.cpp2Cents-d.eiCents;
 if(net<0)throw Error("deductions_exceed_gross");
 const lines:JournalLine[]=[];
 const debit=(accountCode:string,amount:number)=>{if(amount)lines.push({accountCode,debitCents:amount,creditCents:0});};
 const credit=(accountCode:string,amount:number)=>{if(amount)lines.push({accountCode,debitCents:0,creditCents:amount});};
 debit(input.direct?"5010":"6010",gross);
 debit(input.direct?"5020":"6020",d.employerCppCents+d.employerCpp2Cents);
 debit(input.direct?"5020":"6030",d.employerEiCents);
 credit("2100",net);credit("2110",d.cppCents+d.employerCppCents);credit("2120",d.cpp2Cents+d.employerCpp2Cents);credit("2130",d.eiCents+d.employerEiCents);credit("2140",d.incomeTaxCents);
 const journal:JournalDraft={date:input.date,description:d.source==="LINKOTEQ_REVIEWED_ENGINE"?"Monthly employee payroll draft — owner-reviewed engine":"Monthly employee payroll draft — verified deductions",currency:"CAD",lines};
 validateJournal(journal);
 return {grossCents:gross,netCents:net,employerContributionCents:d.employerCppCents+d.employerCpp2Cents+d.employerEiCents,journal,status:"draft_requires_approval" as const};
}
