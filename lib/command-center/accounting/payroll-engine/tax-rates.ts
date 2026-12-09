// T4127 Table 8.1/8.2 and Ontario Option 1 factors transcribed from
// Linkoteq supplemental Deep Research report dated 2026-12-09.
// Amounts: integer CAD cents; rates: parts per million. Not PDOC certified.
export type Band=readonly [lowerCents:number,ratePpm:number,constantCents:number];
export type TaxRates=Readonly<{
 federal:readonly Band[];ontario:readonly Band[];bpaMax:number;bpaMin:number;bpaFrom:number;bpaTo:number;
 cea:number;ontarioBpa:number;reductionBase:number;dependentReduction:number;surtax1:number;surtax2:number;cppBaseMax:number;
}>;
const bands=(rows:readonly Band[]):readonly Band[]=>Object.freeze(rows.map(r=>Object.freeze(r)));
const f26=bands([[0,140000,0],[5852300,205000,380400],[11704500,260000,1024100],[18144000,290000,1568500],[25848200,330000,2602400]]);
const o26=bands([[0,50500,0],[5389100,91500,221000],[10778500,111600,437600],[15000000,121600,587600],[22000000,131600,807600]]);
const f27=bands([[0,140000,0],[6004400,205000,390300],[12008800,260000,1050800],[18615700,290000,1609200],[26520300,330000,2670100]]);
const o27=bands([[0,50500,0],[5502300,91500,225600],[11004900,111600,446800],[15000000,121600,596800],[22000000,131600,816800]]);
export const TAX_RATES:Readonly<Record<2026|2027,TaxRates>>=Object.freeze({
 2026:Object.freeze({federal:f26,ontario:o26,bpaMax:1645200,bpaMin:1482900,bpaFrom:18144000,bpaTo:25848200,cea:150100,ontarioBpa:1298900,reductionBase:30000,dependentReduction:55400,surtax1:581800,surtax2:744600,cppBaseMax:351945}),
 2027:Object.freeze({federal:f27,ontario:o27,bpaMax:1687900,bpaMin:1521400,bpaFrom:18615700,bpaTo:26520300,cea:154000,ontarioBpa:1326100,reductionBase:30600,dependentReduction:56600,surtax1:594000,surtax2:760300,cppBaseMax:347700})
});
