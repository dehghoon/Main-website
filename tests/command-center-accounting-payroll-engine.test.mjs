import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';
const req=createRequire(import.meta.url),base='lib/command-center/accounting/payroll-engine';
const cache=new Map();
function load(name){
 if(cache.has(name))return cache.get(name);
 const exports={};cache.set(name,exports);
 const code=ts.transpileModule(fs.readFileSync(path.join(base,name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',code)(n=>n.startsWith('./')?load(n.slice(2)):req(n),exports);return exports;
}
const {calculateRegularContributionShadow:calc,zeroYtd}=load('contributions'),{selectContributionRates:rates,CONTRIBUTION_RATE_SETS:sets}=load('rates'),m=load('money'),tax=load('tax-primitives');
function input(overrides={}){
 return {payDate:'2026-07-31',province:'ON',frequency:'monthly',grossCents:1250000,cppStatus:'subject',eiStatus:'subject',exemptionReference:'',historyReference:'synthetic test history',historyReviewed:true,regularCashOnly:true,fullYearEligibility:true,standardEmployerEi:true,ytd:zeroYtd(2026),...overrides};
}
test('research-transcribed rate data: both year caps and effective pay-date boundaries',()=>{
 assert.equal(rates('2026-12-31').edition,123);assert.equal(rates('2027-01-01').edition,124);
 assert.equal(rates('2026-06-30').edition,122);assert.equal(rates('2026-01-01').edition,122);assert.throws(()=>rates('2025-12-31'),/rate_set_unavailable/);assert.throws(()=>rates('2027-07-01'),/rate_set_unavailable/);assert.throws(()=>rates('2027-02-30'),/invalid_pay_date/);
 for(const r of sets){assert.equal(m.multiplyRate(r.ympe-r.basicExemption,r.cppBasePpm+r.cppAdditionalPpm),r.cppMax);assert.equal(m.multiplyRate(r.yampe-r.ympe,r.cpp2Ppm),r.cpp2Max);assert.equal(m.multiplyRate(r.eiInsurableMax,r.eiPpm),r.eiMax);assert.equal(Number(m.roundRatio(BigInt(r.eiMax)*14n,10n)),r.employerEiMax)}
});
test('regular $12,500 synthetic calculation 2026 and 2027, cents and no unvalidated tax or finalization',()=>{
 const a=calc(input());assert.equal(a.cppCents,72640);assert.equal(a.eiCents,20375);assert.equal(a.cpp2Cents,0);assert.equal(a.employerEiCents,28525);assert.equal(a.periodExemptionCents,29166);
 const b=calc(input({payDate:'2027-01-31',ytd:zeroYtd(2027)}));assert.equal(b.cppCents,70198);assert.equal(b.eiCents,20500);assert.equal(b.employerEiCents,28700);
 for(const x of [a,b]){assert.equal(x.incomeTaxCents,null);assert.equal(x.netPayCents,null);assert.equal(x.craRemittanceCents,null);assert.equal(x.canFinalize,false);assert.equal(x.status,'shadow_only');}
});
test('CRA period exemptions are truncated across regular frequencies',()=>{
 for(const [frequency,expected] of [['weekly',6730],['weekly53',6603],['biweekly',13461],['biweekly27',12962],['semimonthly',14583],['monthly',29166]])assert.equal(calc(input({frequency})).periodExemptionCents,expected);
});
test('low earnings, exact CPP exemption and cent thresholds',()=>{
 for(const gross of [1,29165,29166,29167])assert.equal(calc(input({grossCents:gross})).cppCents,0);
 assert.equal(calc(input({grossCents:29175})).cppCents,1);
 assert.throws(()=>calc(input({grossCents:0})),/zero_regular_pay/);assert.throws(()=>calc(input({grossCents:1.25})),/invalid_money/);
});
test('CPP2 spans only the current pay inside the second band; both endpoints and cap',()=>{
 const y={...zeroYtd(2026),payCount:6,lastPayDate:'2026-06-30',grossCents:7400000,pensionableCents:7400000,insurableCents:7400000,cppCents:420000,employerCppCents:420000,eiCents:112307,employerEiCents:157230};
 const a=calc(input({ytd:y,grossCents:100000}));assert.equal(a.cpp2Cents,1600);assert.equal(a.cppCents,3045);assert.equal(a.eiCents,0);assert.equal(a.nextYtd.cpp2Cents,1600);
 const b=calc(input({ytd:a.nextYtd,payDate:'2026-08-31',grossCents:2000000}));assert.equal(b.cppCents,0);assert.equal(b.cpp2Cents,40000);assert.equal(b.nextYtd.cpp2Cents,41600);
 const c=calc(input({ytd:b.nextYtd,payDate:'2026-09-30'}));assert.equal(c.cpp2Cents,0);
 for(const [prior,gross,expected,priorCpp2] of [[7459999,1,0,0],[7460000,25,1,0],[8499975,25,1,41599],[8500000,100,0,41600]]){
 const y2={...y,grossCents:prior,pensionableCents:prior,insurableCents:0,eiCents:0,employerEiCents:0,cppCents:423045,employerCppCents:423045,cpp2Cents:priorCpp2,employerCpp2Cents:priorCpp2};
 assert.equal(calc(input({ytd:y2,grossCents:gross})).cpp2Cents,expected);
 }
});
test('full regular monthly run respects annual maxima in 2027 without mutating history',()=>{
 let y=zeroYtd(2027); // first half only is released for shadow; 2026 historical YTD supports second-half tests
 for(let n=1;n<=6;n++){
 const before=JSON.stringify(y);const x=calc(input({payDate:'2027-'+String(n).padStart(2,'0')+'-28',grossCents:2500000,ytd:y}));assert.equal(JSON.stringify(y),before);y=x.nextYtd;
 }
 assert.equal(y.cppCents,420900);assert.equal(y.cpp2Cents,42800);assert.equal(y.eiCents,116112);assert.ok(y.employerEiCents<=162557);assert.equal(y.payCount,6);
});
test('near annual caps only remaining cents are withheld',()=>{
 const y={...zeroYtd(2026),payCount:5,lastPayDate:'2026-06-30',grossCents:9000000,pensionableCents:8000000,insurableCents:7000000,cppCents:423044,cpp2Cents:41599,eiCents:112306,employerCppCents:423044,employerCpp2Cents:41599,employerEiCents:157229};
 const x=calc(input({ytd:y,grossCents:1000000}));assert.equal(x.cppCents,1);assert.equal(x.eiCents,1);assert.equal(x.employerEiCents,1);assert.equal(x.cpp2Cents,1);
});
test('owner exemption is explicit and cannot silently remove previous contributions',()=>{
 const x=calc(input({eiStatus:'exempt',exemptionReference:'synthetic exemption record'}));assert.equal(x.eiCents,0);assert.equal(x.employerEiCents,0);assert.ok(x.cppCents>0);
 assert.throws(()=>calc(input({eiStatus:'exempt'})),/exemption_reference_required/);
 const normal=calc(input());assert.throws(()=>calc(input({payDate:'2026-08-31',ytd:normal.nextYtd,eiStatus:'exempt',exemptionReference:'synthetic'})),/eligibility_changed/);
});
test('invalid or absent YTD, inconsistent zero, duplicate pay date, unsupported conditions fail closed',()=>{
 const good=calc(input());
 for(const [patch,err] of [[{ytd:undefined},/invalid_ytd/],[{ytd:zeroYtd(2027)},/invalid_ytd/],[{ytd:{...zeroYtd(2026),grossCents:1}},/inconsistent_zero/],[{ytd:good.nextYtd},/invalid_ytd_date/],[{historyReviewed:false},/unsupported_or_unreviewed/],[{regularCashOnly:false},/unsupported_or_unreviewed/],[{fullYearEligibility:false},/unsupported_or_unreviewed/],[{standardEmployerEi:false},/unsupported_or_unreviewed/],[{province:'QC'},/unsupported_or_unreviewed/],[{frequency:'unknown'},/unsupported_frequency/]])assert.throws(()=>calc(input(patch)),err);
});
test('YTD money invariants block impossible pensionable totals and contribution caps',()=>{
 const y={...zeroYtd(2026),payCount:1,lastPayDate:'2026-06-30',grossCents:10000,pensionableCents:10001};
 assert.throws(()=>calc(input({ytd:y})),/inconsistent_ytd/);assert.throws(()=>calc(input({ytd:{...y,pensionableCents:10000,cppCents:423046,employerCppCents:423046}})),/inconsistent_ytd/);
});
test('deterministic repeat preview never writes or changes YTD',()=>{
 const i=input();const a=calc(i),b=calc(i);assert.deepEqual(a,b);assert.deepEqual(i.ytd,zeroYtd(2026));
});
test('synthetic tax primitives preserve sub-cent values, progressive constants and differential tax',()=>{
 const bands=[{lowerCents:0,ratePpm:100000,constantCents:0},{lowerCents:100000,ratePpm:200000,constantCents:10000}];
 assert.equal(tax.bracketTax(100000,bands),10000n*1000000n);assert.equal(tax.bracketTax(150000,bands),20000n*1000000n);
 assert.equal(tax.periodicTaxCents(1_000_000n*12001n,12),1000);assert.equal(tax.differentialTaxCents(1_000_000n*1200n,1_000_000n*1000n),200);
 assert.throws(()=>tax.bracketTax(5,[{lowerCents:1,ratePpm:10,constantCents:0}]),/missing_zero/);
});
test('synthetic Ontario surtax, reduction and premium boundary primitives',()=>{
 const scale=1000000n;
 const s=[{thresholdCents:10000,ratePpm:200000},{thresholdCents:20000,ratePpm:360000}];
 assert.equal(tax.annualSurtax(10000n*scale,s),0n);assert.equal(tax.annualSurtax(30000n*scale,s),7600n*scale);
 assert.equal(tax.annualReduction(1000n*scale,1000),1000n*scale);assert.equal(tax.annualReduction(1500n*scale,1000),500n*scale);assert.equal(tax.annualReduction(2000n*scale,1000),0n);
 const p=[{lowerCents:0,floorCents:0,capCents:0,ratePpm:0},{lowerCents:100000,floorCents:0,capCents:10000,ratePpm:100000}];
 assert.equal(tax.annualPremium(100000,p),0n);assert.equal(tax.annualPremium(150000,p),5000n*scale);assert.equal(tax.annualPremium(300000,p),10000n*scale);
});
test('synthetic annual projection combines TD1 credit, CPP/EI credits, Ontario adjustments without official-rate claim',()=>{
 const r=tax.projectAnnualTax({annualTaxableIncomeCents:100000,federalClaimCents:10000,ontarioClaimCents:10000,annualBaseCppCreditCents:1000,annualEiCreditCents:1000,annualEmploymentCreditCents:1000,federalCreditRatePpm:100000,ontarioCreditRatePpm:50000,ontarioReductionBaseCents:0,federalBands:[{lowerCents:0,ratePpm:100000,constantCents:0}],ontarioBands:[{lowerCents:0,ratePpm:50000,constantCents:0}],surtaxBands:[{thresholdCents:100000,ratePpm:200000}],premiumBands:[{lowerCents:0,floorCents:0,capCents:0,ratePpm:0}]});
 assert.equal(r.federal,8700n*1000000n);assert.equal(r.ontario,4400n*1000000n);assert.equal(r.total,13100n*1000000n);
});

test('official acceptance is explicitly blocked, separate from synthetic tests',()=>{const m=JSON.parse(fs.readFileSync('contracts/command-center/payroll-pdoc-validation-v1.json','utf8'));assert.deepEqual(m.requiredEditions,[122,123,124]);assert.equal(m.status,'blocked_pending_official_fixtures');assert.equal(m.fixtures.length,0);assert.ok(m.requiredCaseFamilies.includes('income_tax_low_mid_high'));assert.equal(calc(input()).canFinalize,false);});

const rt=load('regular-tax'),{Q}=load('rational'),tr=load('tax-rates').TAX_RATES;
const tp=(year=2026,overrides={})=>({year,reviewed:true,ordinaryOption1Only:true,reference:'synthetic reviewed claim',federalMode:'basic',federalClaimCents:0,ontarioMode:'basic',ontarioClaimCents:0,disabledDependants:0,dependantsUnder19:0,additionalTaxCents:0,...overrides});
test('T4127 indexed tax data, exact BPA phase-out and boundaries',()=>{
 for(const yr of [2026,2027]){const t=tr[yr];assert.equal(rt.basicPersonalAmount(Q.of(t.bpaFrom),t).cents(),t.bpaMax);assert.equal(rt.basicPersonalAmount(Q.of(t.bpaTo),t).cents(),t.bpaMin);const mid=Q.of(t.bpaFrom).add(Q.of(t.bpaTo)).mul(1,2);assert.equal(rt.basicPersonalAmount(mid,t).cents(),Math.round((t.bpaMax+t.bpaMin)/2));}
 assert.equal(tr[2026].federal[1][0],5852300);assert.equal(tr[2027].ontario[1][0],5502300);
});
test('Ontario premium exact piecewise bands at and around statutory boundaries',()=>{
 for(const [income,cents] of [[2000000,0],[2500000,30000],[3600000,30000],[3850000,45000],[4800000,45000],[4860000,60000],[7200000,60000],[7260000,75000],[20000000,75000],[20060000,90000]]){
  assert.equal(rt.ontarioPremium(Q.of(income)).cents(),cents);
  assert.ok(rt.ontarioPremium(Q.of(income-1)).cmp(rt.ontarioPremium(Q.of(income)))<=0);assert.ok(rt.ontarioPremium(Q.of(income+1)).cmp(rt.ontarioPremium(Q.of(income)))>=0);
 }
});
test('T4127 124 published CPP2 component example; prior C inferred from published remaining cap',()=>{
 const {calculateCppFormula}=load('cpp-formula'),r=rates('2027-01-01');
 const x=calculateCppFormula(r,24,12,420000,7560000,419598,0);
 assert.equal(x.cppCents,1302);assert.equal(x.cpp2Cents,12400);assert.equal(rt.enhancedCpp(x.cppCents,x.cpp2Cents,47500,10000).cents(),12626);
});
test('T4127 124 published partial-year CPP2 component example (PM=9); no automatic eligibility decision',()=>{
 const {calculateCppFormula}=load('cpp-formula'),r=rates('2027-01-01');
 const x=calculateCppFormula(r,24,9,420000,6300000,315675,21900);
 assert.equal(x.cppCents,0);assert.equal(x.cpp2Cents,10200);assert.equal(rt.enhancedCpp(x.cppCents,x.cpp2Cents,47500,10000).cents(),10200);
 assert.throws(()=>calculateCppFormula(r,24,9,420000,6300000,315676,21900),/invalid_cpp_history/);
});
test('ordinary Option 1 shadow candidate cases use explicit TD1 and balance cents',()=>{
 for(const [year,day,gross] of [[2026,'2026-01-31',600000],[2026,'2026-07-31',1250000],[2027,'2027-01-31',1250000],[2027,'2027-01-31',600000],[2026,'2026-07-31',10000]]){
 const x=rt.calculateRegularTaxShadow(input({payDate:day,grossCents:gross,ytd:zeroYtd(year)}),tp(year));
 assert.equal(x.verification,'CRA_FORMULA_DERIVED_NOT_PDOC_VERIFIED');assert.equal(x.canFinalize,false);
 assert.equal(x.netPayCents+x.incomeTaxCents+x.employeeContributionsCents,gross);
 assert.equal(x.craRemittanceCents,x.incomeTaxCents+x.employeeContributionsCents+x.employerContributionsCents);
 assert.ok(Math.abs(x.roundingDifferenceCents)<=1);assert.ok(x.incomeTaxCents>=0);
 }
});
test('explicit zero claims, additional withholding, dependent reduction and EI exemption affect result',()=>{
 const a=rt.calculateRegularTaxShadow(input({grossCents:600000}),tp());
 const b=rt.calculateRegularTaxShadow(input({grossCents:600000}),tp(2026,{federalMode:'explicit',ontarioMode:'explicit'}));assert.ok(b.incomeTaxCents>a.incomeTaxCents);
 const c=rt.calculateRegularTaxShadow(input({grossCents:600000}),tp(2026,{additionalTaxCents:1234}));assert.equal(c.incomeTaxCents,a.incomeTaxCents+1234);
 const d=rt.calculateRegularTaxShadow(input({grossCents:600000,eiStatus:'exempt',exemptionReference:'synthetic evidence'}),tp());assert.equal(d.eiCents,0);assert.equal(d.trace.annualEiCreditCents.numerator,'0');
 const low=input({grossCents:250000});assert.ok(rt.calculateRegularTaxShadow(low,tp(2026,{dependantsUnder19:1})).incomeTaxCents<=rt.calculateRegularTaxShadow(low,tp()).incomeTaxCents);
});
test('tax profile invalid, ambiguous and unsupported fail closed',()=>{
 for(const p of [null,tp(2027),tp(2026,{reviewed:false}),tp(2026,{ordinaryOption1Only:false}),tp(2026,{federalClaimCents:100}),tp(2026,{disabledDependants:-1}),tp(2026,{additionalTaxCents:999999999})])assert.throws(()=>rt.calculateRegularTaxShadow(input(),p));
});
test('cap-reaching or later periods retain annual base CPP and EI credits',()=>{
 const y={...zeroYtd(2026),payCount:6,lastPayDate:'2026-06-30',grossCents:7500000,pensionableCents:7500000,insurableCents:7500000,cppCents:423045,employerCppCents:423045,eiCents:112307,employerEiCents:157230,cpp2Cents:1600,employerCpp2Cents:1600};
 const x=rt.calculateRegularTaxShadow(input({ytd:y}),tp());assert.equal(x.cppCents,0);assert.equal(x.eiCents,0);assert.equal(x.trace.annualBaseCppCreditCents.numerator,'351945');assert.equal(x.trace.annualEiCreditCents.numerator,'112307');
});

test('independent Python Fraction implementation of the same T4127 formula report: candidate values, not PDOC fixtures',()=>{
 for(const [year,gross,cpp,ei,fed,on,total,net,remit] of [[2026,600000,33965,9780,63918,33595,97514,458741,188916],[2026,1250000,72640,20375,210123,121247,331370,825615,525550],[2026,10000,0,163,0,0,0,9837,391],[2027,600000,32823,9840,62665,33139,95804,461533,185066],[2027,1250000,70198,20500,207359,119201,326560,832742,516156],[2027,10000,0,164,0,0,0,9836,394]]){
 const x=rt.calculateRegularTaxShadow(input({payDate:year+'-01-31',grossCents:gross,ytd:zeroYtd(year)}),tp(year));
 assert.deepEqual([x.cppCents,x.eiCents,x.federalTaxCents,x.ontarioTaxCents,x.incomeTaxCents,x.netPayCents,x.craRemittanceCents],[cpp,ei,fed,on,total,net,remit]);
 }
});
const yl=load('ytd-ledger');
const opening={id:'open',workerId:'synthetic-worker',year:2026,key:'opening-2026',sourceHash:'a'.repeat(64),payDate:'2026-01-01',kind:'OPENING',periodKey:null,reversalOf:null,payCount:0,amounts:{grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0,incomeTaxCents:0}};
const pay={...opening,id:'p1',key:'pay-1',sourceHash:'b'.repeat(64),payDate:'2026-01-31',kind:'PAY',periodKey:'2026-01',payCount:1,amounts:{grossCents:600000,pensionableCents:600000,insurableCents:600000,cppCents:33965,cpp2Cents:0,eiCents:9780,employerCppCents:33965,employerCpp2Cents:0,employerEiCents:13692,incomeTaxCents:97514}};
const append=(events,version,event)=>yl.planLedgerAppend('synthetic-worker',2026,events,version,event);
test('ledger requires explicit reviewed opening, optimistic version, unique idempotency and active period',()=>{
 assert.throws(()=>append([],0,pay),/duplicate_or_out_of_order/);
 const o=append([],0,opening),p=append([o.event],1,pay);assert.equal(p.state.ytd.grossCents,600000);assert.equal(p.state.incomeTaxCents,97514);assert.equal(p.state.version,2);
 const events=[o.event,p.event],before=JSON.stringify(events);assert.equal(append(events,1,pay).replayed,true);assert.throws(()=>append(events,1,{...pay,key:'pay-2',id:'p2'}),/stale_ytd/);assert.throws(()=>append(events,2,{...pay,key:'pay-2',id:'p2'}),/duplicate_or_out_of_order/);assert.throws(()=>append(events,2,{...pay,sourceHash:'c'.repeat(64)}),/idempotency_conflict/);assert.equal(JSON.stringify(events),before);
});
test('ledger reversal preserves original, blocks duplicate and older reversal, supports corrected replacement',()=>{
 const o=append([],0,opening).event,p=append([o],1,pay).event;
 const p2=append([o,p],2,{...pay,id:'p2',key:'pay-2',payDate:'2026-02-28',periodKey:'2026-02'}).event;
 const rev={...pay,id:'r1',key:'reverse-1',kind:'REVERSAL',reversalOf:'p1',sourceHash:'d'.repeat(64)};
 assert.throws(()=>append([o,p,p2],3,rev),/invalid_reversal/);
 const r=append([o,p],2,rev);assert.equal(r.state.ytd.grossCents,0);assert.equal(r.state.ytd.payCount,0);assert.equal(r.state.incomeTaxCents,0);assert.throws(()=>append([o,p,r.event],3,{...rev,id:'r2',key:'reverse-2'}),/invalid_reversal/);
 const repl=append([o,p,r.event],3,{...pay,id:'p3',key:'replacement',sourceHash:'e'.repeat(64)});assert.equal(repl.state.ytd.grossCents,600000);assert.equal(repl.state.version,4);assert.equal(repl.state.activePeriodKeys[0],'2026-01');
});

test('published 2026 bonus example allocation F5 34.33 splits 9.81 and 24.52',()=>{
 const b=load('bonus-primitives'),a=b.allocateEnhancedCpp(Q.of(3433),100000,250000);
 assert.equal(a.regularCents,981);assert.equal(a.nonperiodicCents,2452);assert.equal(a.regular.add(a.nonperiodic).cmp(Q.of(3433)),0);
 const x=b.bonusAnnualization({payPeriods:52,regularNetTaxable:Q.of(100000).sub(a.regular),currentBonusNetTaxable:Q.of(250000).sub(a.nonperiodic),priorBonusNetTaxable:Q.of(150000),annualAuthorizedDeductions:Q.of(0)});
 assert.equal(x.withBonus.sub(x.withoutBonus).cmp(Q.of(250000).sub(a.nonperiodic)),0);assert.equal(x.canFinalize,false);
 assert.throws(()=>b.allocateEnhancedCpp(Q.of(1),0,0),/invalid_bonus_allocation/);
});

test('opening planner requires documented actual dates, exact cents, valid caps and stable identity',()=>{
 const {buildOpeningEvent}=load('opening'),worker='22222222-2222-4222-8222-222222222222',hash='a'.repeat(64);
 const z=zeroYtd(2026),a=buildOpeningEvent(worker,'2026-12-31',z,0,hash,'2026-12-09');
 assert.equal(a.event.kind,'OPENING');assert.equal(a.event.payCount,0);assert.equal(a.event.payDate,'2026-01-01');assert.equal(a.event.sourceHash,hash);assert.equal(a.objectPath,'payroll-opening/'+worker+'/2026/'+hash+'.pdf');assert.equal(buildOpeningEvent(worker,'2026-12-20',z,0,hash,'2026-12-09').event.id,a.event.id);
 assert.throws(()=>buildOpeningEvent(worker,'2026-12-31',z,1,hash,'2026-12-09'),/invalid_opening_totals/);
 assert.throws(()=>buildOpeningEvent(worker,'2027-01-31',zeroYtd(2027),0,hash,'2026-12-09'),/future_opening/);
 const y={...z,payCount:1,lastPayDate:'2026-12-10',grossCents:10000,pensionableCents:10000,insurableCents:10000};
 assert.throws(()=>buildOpeningEvent(worker,'2026-12-31',y,0,hash,'2026-12-09'),/future_opening/);
 assert.throws(()=>buildOpeningEvent(worker,'2026-12-31',{...y,lastPayDate:'2026-11-30'},10001,hash,'2026-12-09'),/invalid_opening_totals/);
});

test('nonperiodic differential uses both federal and Ontario annual projections; explicit credits and threshold guards',()=>{
 const {calculateBonusDifferentialProjection:b}=load('bonus-projection');
 const c={federalMode:'basic',federalClaimCents:0,ontarioMode:'basic',ontarioClaimCents:0,baseCppCreditCents:351945,eiCreditCents:112307,employmentCreditCents:150100,eligibleDependants:0};
 const x={payDate:'2026-07-31',regularMethodReviewed:true,creditsReviewed:true,lowIncomeRuleExcluded:true,payPeriods:12,regularCents:1250000,bonusCents:100000,enhancedCppTotalCents:0,priorNetBonusCents:0,regularOtherDeductionsCents:0,currentBonusOtherDeductionsCents:0,annualAuthorizedDeductionsCents:0,withoutBonusCredits:c,withBonusCredits:c};
 const r=b(x);assert.equal(r.canFinalize,false);assert.equal(r.verification,'RESEARCH_ONLY_NOT_PDOC_VERIFIED');assert.ok(r.bonusIncomeTaxCents>26000);assert.ok(BigInt(r.federalDelta.numerator)>0n);assert.ok(BigInt(r.ontarioDelta.numerator)>0n);
 assert.throws(()=>b({...x,regularCents:1000}),/bonus_low_income_rule_unvalidated/);assert.throws(()=>b({...x,lowIncomeRuleExcluded:false}),/reviewed_bonus_scope_required/);assert.throws(()=>b({...x,withBonusCredits:{...c,baseCppCreditCents:351946}}),/invalid_bonus_credits/);
});
test('PDOC comparison matches cents exactly and reports even one cent mismatch; synthetic test is not evidence',()=>{
 const {compareRegularFixture:compare,expectedKeys}=load('pdoc-compare');
 const i=input({grossCents:600000}),p=tp(),a=rt.calculateRegularTaxShadow(i,p);
 const expected=Object.fromEntries(expectedKeys.map(k=>[k,a[k]])),f={id:'synthetic-only',edition:123,caseFamilies:['regular_pay'],input:i,taxProfile:p,expected};
 assert.equal(compare(f).matched,true);assert.equal(compare(f).canFinalize,false);
 const bad=compare({...f,expected:{...expected,incomeTaxCents:expected.incomeTaxCents+1}});assert.deepEqual(bad.differences,[{field:'incomeTaxCents',actual:expected.incomeTaxCents,expected:expected.incomeTaxCents+1,delta:-1}]);
 assert.throws(()=>compare({...f,edition:124}),/fixture_edition_mismatch/);assert.throws(()=>compare({...f,expected:{...expected,netPayCents:null}}));
});

// Third-party reported outputs are regression evidence, not official acceptance.
const thirdParty=JSON.parse(fs.readFileSync('contracts/command-center/payroll-third-party-regression-v1.json','utf8'));
test('third-party regression remains separate from official PDOC acceptance',()=>{
 assert.equal(thirdParty.classification,'THIRD_PARTY_REPORTED_PDOC_NOT_ORIGINAL_CRA_EVIDENCE');
 assert.equal(thirdParty.cases.length,6);
 const manifest=JSON.parse(fs.readFileSync('contracts/command-center/payroll-pdoc-validation-v1.json','utf8'));
 assert.equal(manifest.status,'blocked_pending_official_fixtures');assert.equal(manifest.fixtures.length,0);
});
for(const c of thirdParty.cases)test('third-party regression '+c.id+' (not original CRA evidence)',()=>{
 const x=rt.calculateRegularTaxShadow(input({payDate:c.payDate,frequency:'biweekly',grossCents:c.grossCents,ytd:zeroYtd(2026)}),tp(2026));
 assert.equal(x.edition,c.edition);assert.equal(x.canFinalize,false);
 for(const [field,expected] of Object.entries(c.expected))assert.equal(x[field],expected,c.id+' '+field);
 assert.equal(c.grossCents-c.expected.incomeTaxCents-c.expected.cppCents-c.expected.cpp2Cents-c.expected.eiCents,c.expected.netPayCents);
});
