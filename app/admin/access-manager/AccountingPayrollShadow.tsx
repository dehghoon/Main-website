"use client";
import {useEffect,useRef,useState} from "react";
import type {YtdState} from "@/lib/command-center/accounting/payroll-engine/contributions";
type Result={status:"shadow_only";edition:number;rateSetId:string;grossCents:number;periodExemptionCents:number;cppCents:number;cpp2Cents:number;eiCents:number;employerCppCents:number;employerCpp2Cents:number;employerEiCents:number;employerContributionsCents:number;employeeContributionsCents:number;canFinalize:false;incomeTaxCents:number|null;netPayCents:number|null;craRemittanceCents:number|null;federalTaxCents?:number;ontarioTaxCents?:number;additionalTaxCents?:number;roundingDifferenceCents?:number};
type Props={token:string;language:"en"|"fa";person:string;month:string;payDate:string;kind:string};
const fields=[["grossCents","Prior gross","ناخالص قبلی"],["pensionableCents","Prior CPP-pensionable earnings","درآمد مشمول CPP قبلی"],["insurableCents","Prior EI-insurable earnings","درآمد مشمول EI قبلی"],["cppCents","Prior employee CPP","CPP قبلی کارمند"],["cpp2Cents","Prior employee CPP2","CPP2 قبلی کارمند"],["eiCents","Prior employee EI","EI قبلی کارمند"],["employerEiCents","Prior employer EI","EI قبلی کارفرما"]] as const;
const field={display:"block",width:"100%"};
function parseCents(s:string){
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(s.trim()))throw Error("invalid_money");
 const [whole,frac=""]=s.trim().split(".");return Number(whole)*100+Number(frac.padEnd(2,"0"));
}
const cad=(n:number)=>"CAD "+(n/100).toFixed(2);
export default function AccountingPayrollShadow({token,language,person,month,payDate,kind}:Props){
 const fa=language==="fa",t=(en:string,per:string)=>fa?per:en;
 const [cpp,setCpp]=useState(""),[ei,setEi]=useState(""),[history,setHistory]=useState(""),[reference,setReference]=useState(""),[exemption,setExemption]=useState("");
 const [payCount,setPayCount]=useState(""),[lastPayDate,setLastPayDate]=useState(""),[values,setValues]=useState<Record<string,string>>({});
 const [taxMode,setTaxMode]=useState(""),[taxReference,setTaxReference]=useState(""),[fedMode,setFedMode]=useState(""),[onMode,setOnMode]=useState(""),[fedClaim,setFedClaim]=useState(""),[onClaim,setOnClaim]=useState(""),[disabledDeps,setDisabledDeps]=useState(""),[under19,setUnder19]=useState(""),[extraTax,setExtraTax]=useState(""),[taxReviewed,setTaxReviewed]=useState(false);
 const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{request.current?.abort();setCpp("");setEi("");setHistory("");setReference("");setExemption("");setPayCount("");setLastPayDate("");setValues({});setTaxMode("");setTaxReference("");setFedMode("");setOnMode("");setFedClaim("");setOnClaim("");setDisabledDeps("");setUnder19("");setExtraTax("");setTaxReviewed(false);setConfirmed(false);setResult(null);setError("");setBusy(false);return()=>request.current?.abort()},[token,person,month,payDate]);
 const taxChanged=()=>{setTaxReviewed(false);setResult(null);setError("");};
 const changed=()=>{setConfirmed(false);setResult(null);setError("");};
 const taxReady=taxMode==="contributions"||(taxMode==="full"&&taxReviewed&&taxReference.trim().length>=3&&fedMode&&onMode&&(fedMode==="basic"||fedClaim.trim())&&(onMode==="basic"||onClaim.trim())&&/^\d{1,2}$/.test(disabledDeps)&&/^\d{1,2}$/.test(under19)&&extraTax.trim());
 const ready=!!(taxReady&&token&&person&&month&&payDate&&cpp&&ei&&history&&reference.trim().length>=3&&confirmed&&((cpp!=="exempt"&&ei!=="exempt")||exemption.trim().length>=3)&&(history==="none"||(payCount&&lastPayDate&&fields.every(([key])=>values[key]?.trim()))));
 async function calculate(){
  if(!ready||busy)return;
  const c=new AbortController();request.current?.abort();request.current=c;setBusy(true);setResult(null);setError("");
  try{
   const ytd:YtdState={year:Number(payDate.slice(0,4)),payCount:0,lastPayDate:null,grossCents:0,pensionableCents:0,insurableCents:0,cppCents:0,cpp2Cents:0,eiCents:0,employerCppCents:0,employerCpp2Cents:0,employerEiCents:0};
   if(history==="prior"){
    if(!/^\d{1,2}$/.test(payCount)||Number(payCount)<1)throw Error("invalid_ytd_period");
    ytd.payCount=Number(payCount);ytd.lastPayDate=lastPayDate;
    for(const [key] of fields)ytd[key]=parseCents(values[key]??"");
    ytd.employerCppCents=ytd.cppCents;ytd.employerCpp2Cents=ytd.cpp2Cents;
   }
   const taxProfile=taxMode==="full"?{year:Number(payDate.slice(0,4)),reviewed:taxReviewed,ordinaryOption1Only:taxReviewed,reference:taxReference,federalMode:fedMode,federalClaimCents:fedMode==="basic"?0:parseCents(fedClaim),ontarioMode:onMode,ontarioClaimCents:onMode==="basic"?0:parseCents(onClaim),disabledDependants:Number(disabledDeps),dependantsUnder19:Number(under19),additionalTaxCents:parseCents(extraTax)}:undefined;
   const response=await fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},cache:"no-store",signal:c.signal,body:JSON.stringify({action:"shadow_calculate",profileId:person,month,payDate,kind,shadow:{cppStatus:cpp,eiStatus:ei,historyReference:reference,exemptionReference:exemption,historyReviewed:confirmed,regularCashOnly:confirmed,fullYearEligibility:confirmed,standardEmployerEi:confirmed,ytd,taxProfile}})});
   const b=await response.json();
   if(!response.ok||b.status!=="shadow_only"||b.canFinalize!==false||(taxMode==="contributions"?(b.incomeTaxCents!==null||b.netPayCents!==null||b.craRemittanceCents!==null):b.verification!=="CRA_FORMULA_DERIVED_NOT_PDOC_VERIFIED"||![b.incomeTaxCents,b.netPayCents,b.craRemittanceCents,b.federalTaxCents,b.ontarioTaxCents,b.additionalTaxCents].every(n=>Number.isSafeInteger(n)&&n>=0)))throw Error(typeof b.error==="string"?b.error:"invalid_shadow_response");
   if(!c.signal.aborted)setResult(b);
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"shadow_failed")}
  finally{if(!c.signal.aborted)setBusy(false)}
 }
 return <section style={{border:"1px solid #aaa",borderRadius:8,padding:12,margin:"12px 0",minWidth:0}}>
 <h4>{t("Automatic payroll — validation preview","محاسبه خودکار حقوق — پیش‌نمایش اعتبارسنجی")}</h4>
 <p>{t("Research-based CPP, CPP2, EI and optional ordinary-pay income tax preview. Not PDOC-validated. Nothing is saved or copied to payroll.","پیش‌نمایش CPP، CPP2، EI و مالیات حقوق عادی بر مبنای پژوهش. هنوز با PDOC اعتبارسنجی نشده است. هیچ مبلغی ذخیره یا به فیش منتقل نمی‌شود.")}</p>
 {!payDate?<p>{t("Choose the actual pay date above.","ابتدا تاریخ واقعی پرداخت را انتخاب کنید.")}</p>:<>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>CPP<select style={field} value={cpp} onChange={e=>{setCpp(e.target.value);changed()}}><option value="">—</option><option value="subject">{t("Pensionable","مشمول")}</option><option value="exempt">{t("Exempt — documented","معاف — مستند")}</option></select></label>
 <label>EI<select style={field} value={ei} onChange={e=>{setEi(e.target.value);changed()}}><option value="">—</option><option value="subject">{t("Insurable","مشمول")}</option><option value="exempt">{t("Exempt — documented","معاف — مستند")}</option></select></label>
 {(cpp==="exempt"||ei==="exempt")&&<label>{t("Exemption reference (no sensitive identifiers)","مرجع معافیت (بدون اطلاعات محرمانه)")}<input style={field} maxLength={200} value={exemption} onChange={e=>{setExemption(e.target.value);changed()}}/></label>}
 <label>{t("Payroll history for pay-date year","سابقه حقوق در سال تاریخ پرداخت")}<select style={field} value={history} onChange={e=>{setHistory(e.target.value);changed()}}><option value="">—</option><option value="none">{t("Confirmed first pay with this employer this year","تأیید می‌کنم اولین پرداخت سال توسط همین کارفرما است")}</option><option value="prior">{t("Prior pay records exist","پرداخت قبلی وجود دارد")}</option></select></label>
 {history==="prior"&&<>
 <label>{t("Number of prior pay periods","تعداد دوره‌های پرداخت قبلی")}<input style={field} inputMode="numeric" value={payCount} onChange={e=>{setPayCount(e.target.value);changed()}}/></label>
 <label>{t("Last pay date","آخرین تاریخ پرداخت")}<input style={field} type="date" value={lastPayDate} onChange={e=>{setLastPayDate(e.target.value);changed()}}/></label>
 {fields.map(([key,en,per])=><label key={key}>{t(en,per)} (CAD)<input style={field} inputMode="decimal" value={values[key]??""} onChange={e=>{setValues(v=>({...v,[key]:e.target.value}));changed()}}/></label>)}
 <p>{t("Prior employer CPP and CPP2 are assumed equal to employee contributions only in this standard preview. Enter zero explicitly where applicable.","در این پیش‌نمایش استاندارد، CPP و CPP2 قبلی کارفرما برابر سهم کارمند فرض می‌شوند. صفر را در صورت نیاز صریح وارد کنید.")}</p></>}
 <label>{t("Reviewed YTD source reference","مرجع سوابق سال جاری")}<input style={field} maxLength={200} value={reference} onChange={e=>{setReference(e.target.value);changed()}}/></label>
 <label><input type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);setResult(null)}}/> {t("I reviewed this employer's actual YTD records and confirm ordinary regular cash pay, unchanged full-year CPP/EI eligibility, standard employer EI, no bonus, non-cash benefit, leave, overtime, or other adjustment.","سوابق واقعی امسال این کارفرما را بررسی کرده‌ام و پرداخت عادی نقدی، وضعیت ثابت مشمولیت CPP/EI، سهم استاندارد EI و نبود پاداش، مزایای غیرنقدی، مرخصی، اضافه‌کاری یا تعدیلات دیگر را تأیید می‌کنم.")}</label>
 <label>{t("Calculation scope","دامنه محاسبه")}<select style={field} value={taxMode} onChange={e=>{setTaxMode(e.target.value);taxChanged()}}><option value="">—</option><option value="contributions">{t("Contributions only","فقط کسورات بیمه‌ای")}</option><option value="full">{t("Ordinary pay with income tax","حقوق عادی همراه مالیات درآمد")}</option></select></label>
 {taxMode==="full"&&<>
 <label>{t("Federal TD1 claim","اعتبار فرم TD1 فدرال")}<select style={field} value={fedMode} onChange={e=>{setFedMode(e.target.value);taxChanged()}}><option value="">—</option><option value="basic">{t("Basic personal amount only (income-adjusted)","فقط اعتبار پایه متناسب با درآمد")}</option><option value="explicit">{t("Reviewed total claim (including zero)","مجموع اعتبار تأییدشده (از جمله صفر)")}</option></select></label>
 {fedMode==="explicit"&&<label>TD1 total (CAD)<input style={field} inputMode="decimal" value={fedClaim} onChange={e=>{setFedClaim(e.target.value);taxChanged()}}/></label>}
 <label>{t("Ontario TD1ON claim","اعتبار فرم TD1ON")}<select style={field} value={onMode} onChange={e=>{setOnMode(e.target.value);taxChanged()}}><option value="">—</option><option value="basic">{t("Basic personal amount only","فقط اعتبار پایه")}</option><option value="explicit">{t("Reviewed total claim (including zero)","مجموع اعتبار تأییدشده (از جمله صفر)")}</option></select></label>
 {onMode==="explicit"&&<label>TD1ON total (CAD)<input style={field} inputMode="decimal" value={onClaim} onChange={e=>{setOnClaim(e.target.value);taxChanged()}}/></label>}
 <label>{t("Eligible disabled dependants (Ontario reduction)","افراد تحت تکفل دارای معلولیت واجد شرایط")}<input style={field} inputMode="numeric" value={disabledDeps} onChange={e=>{setDisabledDeps(e.target.value);taxChanged()}}/></label>
 <label>{t("Eligible dependants under 19 (Ontario reduction)","افراد تحت تکفل زیر ۱۹ سال واجد شرایط")}<input style={field} inputMode="numeric" value={under19} onChange={e=>{setUnder19(e.target.value);taxChanged()}}/></label>
 <label>{t("Additional withholding requested per pay (CAD)","مالیات اضافی درخواستی هر دوره (دلار کانادا)")}<input style={field} inputMode="decimal" value={extraTax} onChange={e=>{setExtraTax(e.target.value);taxChanged()}}/></label>
 <label>{t("Reviewed TD1/TD1ON reference (no sensitive identifiers)","مرجع بررسی TD1 و TD1ON (بدون شناسه محرمانه)")}<input style={field} maxLength={200} value={taxReference} onChange={e=>{setTaxReference(e.target.value);taxChanged()}}/></label>
 <label><input type="checkbox" checked={taxReviewed} onChange={e=>{setTaxReviewed(e.target.checked);setResult(null)}}/> {t("Reviewed tax profile for pay-date year. Ordinary Option 1 only: no other tax deductions/credits, pension or union deductions, claim-code E, bonus, retroactive pay, or special cases.","پروفایل مالیاتی سال پرداخت را بررسی کردم. فقط حقوق عادی Option 1؛ بدون سایر کسورات یا اعتبارات، سهم بازنشستگی یا اتحادیه، کد E، پاداش، حقوق معوق یا وضعیت خاص.")}</label>
 </>}
 <button type="button" disabled={!ready||busy} onClick={()=>void calculate()}>{busy?t("Calculating…","در حال محاسبه…"):t("Calculate shadow preview","محاسبه پیش‌نمایش آزمایشی")}</button>
 </fieldset>
 {error&&<p role="alert">{t("Preview blocked: ","پیش‌نمایش مسدود شد: ")}{error}</p>}
 {result&&<div role="status"><p><strong>{result.rateSetId} · {t("Not PDOC-validated","اعتبارسنجی PDOC انجام نشده")}</strong></p><p>{t("Gross","ناخالص")}: {cad(result.grossCents)} · {t("CPP exemption","معافیت CPP")}: {cad(result.periodExemptionCents)}</p>
 <table style={{width:"100%"}}><thead><tr><th></th><th>{t("Employee","کارمند")}</th><th>{t("Employer","کارفرما")}</th></tr></thead><tbody>{([["CPP",result.cppCents,result.employerCppCents],["CPP2",result.cpp2Cents,result.employerCpp2Cents],["EI",result.eiCents,result.employerEiCents]] as const).map(([label,a,b])=><tr key={label}><th>{label}</th><td>{cad(a)}</td><td>{cad(b)}</td></tr>)}<tr><th>{t("Total","جمع")}</th><td>{cad(result.employeeContributionsCents)}</td><td>{cad(result.employerContributionsCents)}</td></tr></tbody></table>
 {result.incomeTaxCents!==null&&result.netPayCents!==null&&result.craRemittanceCents!==null&&<><p>{t("Federal tax (rounded display)","مالیات فدرال (نمایش گرد شده)")}: {cad(result.federalTaxCents??0)} · {t("Ontario tax (rounded display)","مالیات انتاریو (نمایش گرد شده)")}: {cad(result.ontarioTaxCents??0)}</p><p>{t("Combined withholding","مالیات مجموع")}: {cad(result.incomeTaxCents)} · {t("Estimated net pay","خالص حقوق آزمایشی")}: {cad(result.netPayCents)} · {t("Estimated CRA liability","بدهی آزمایشی CRA")}: {cad(result.craRemittanceCents)}</p></>}
 <p>{t("Continue with verified CRA PDOC values below. This preview cannot issue payroll.","برای تهیه سند از مقادیر معتبر PDOC در بخش پایین استفاده کنید. این پیش‌نمایش مجوز صدور حقوق ندارد.")}</p></div>}
 </>}
 </section>;
}
