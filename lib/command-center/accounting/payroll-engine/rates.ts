// Source: Linkoteq Deep Research, 2026-12-09, T4127 editions 122, 123 and 124.
// These are research-transcribed contribution parameters, not a PDOC-certified release.
// All amounts are cents; all rates are integer parts per million.
export type ContributionRateSet=Readonly<{
 id:string;edition:122|123|124;year:2026|2027;from:string;through:string;source:string;
 ympe:number;yampe:number;basicExemption:number;cppBasePpm:number;cppAdditionalPpm:number;
 cppMax:number;cpp2Ppm:number;cpp2Max:number;eiInsurableMax:number;eiPpm:number;eiMax:number;
 employerEiMax:number;
}>;
export const CONTRIBUTION_RATE_SETS:readonly ContributionRateSet[]=Object.freeze([
 Object.freeze({id:"CRA-T4127-122-ON",edition:122,year:2026,from:"2026-01-01",through:"2026-06-30",source:"https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jan-122nd-edition-effective-january-1-2026/t4127-jan-payroll-deductions-formulas-computer-programs.html",ympe:7460000,yampe:8500000,basicExemption:350000,cppBasePpm:49500,cppAdditionalPpm:10000,cppMax:423045,cpp2Ppm:40000,cpp2Max:41600,eiInsurableMax:6890000,eiPpm:16300,eiMax:112307,employerEiMax:157230}),
 Object.freeze({id:"CRA-T4127-123-ON",edition:123,year:2026,from:"2026-07-01",through:"2026-12-31",source:"https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jul-123rd-edition-effective-july-1-2026/t4127-jul-payroll-deductions-formulas.html",ympe:7460000,yampe:8500000,basicExemption:350000,cppBasePpm:49500,cppAdditionalPpm:10000,cppMax:423045,cpp2Ppm:40000,cpp2Max:41600,eiInsurableMax:6890000,eiPpm:16300,eiMax:112307,employerEiMax:157230}),
 Object.freeze({id:"CRA-T4127-124-ON",edition:124,year:2027,from:"2027-01-01",through:"2027-06-30",source:"https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html",ympe:7670000,yampe:8740000,basicExemption:350000,cppBasePpm:47500,cppAdditionalPpm:10000,cppMax:420900,cpp2Ppm:40000,cpp2Max:42800,eiInsurableMax:7080000,eiPpm:16400,eiMax:116112,employerEiMax:162557})
]);
export function validDate(s:unknown):s is string{
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
}
export function selectContributionRates(payDate:string):ContributionRateSet{
 if(!validDate(payDate))throw Error("invalid_pay_date");
 const found=CONTRIBUTION_RATE_SETS.filter(r=>r.from<=payDate&&payDate<=r.through);
 if(found.length!==1)throw Error("rate_set_unavailable");
 return found[0];
}
