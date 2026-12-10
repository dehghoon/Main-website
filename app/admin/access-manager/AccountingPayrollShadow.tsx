"use client";
import {useEffect,useRef,useState} from "react";
import AccountingPayrollPrepare from "./AccountingPayrollPrepare";
import type {YtdState} from "@/lib/command-center/accounting/payroll-engine/contributions";
type Result={operational?:{calculationHash:string;pdocRequired:boolean;priorRecorded:number}|null;historySource:"manual_preview"|"supabase_readonly";historyVersion:number|null;priorPayCount:number;status:"shadow_only";edition:number;rateSetId:string;grossCents:number;periodExemptionCents:number;cppCents:number;cpp2Cents:number;eiCents:number;employerCppCents:number;employerCpp2Cents:number;employerEiCents:number;employerContributionsCents:number;employeeContributionsCents:number;canFinalize:false;incomeTaxCents:number|null;netPayCents:number|null;craRemittanceCents:number|null;federalTaxCents?:number;ontarioTaxCents?:number;additionalTaxCents?:number;roundingDifferenceCents?:number};
type Props={token:string;language:"en"|"fa";person:string;month:string;payDate:string;kind:string;onPrepared?:()=>void};
const fields=[["grossCents","Prior gross","ناخالص قبلی"],["pensionableCents","Prior CPP-pensionable earnings","درآمد مشمول CPP قبلی"],["insurableCents","Prior EI-insurable earnings","درآمد مشمول EI قبلی"],["cppCents","Prior employee CPP","CPP قبلی کارمند"],["cpp2Cents","Prior employee CPP2","CPP2 قبلی کارمند"],["eiCents","Prior employee EI","EI قبلی کارمند"],["employerEiCents","Prior employer EI","EI قبلی کارفرما"]] as const;
const field={display:"block",width:"100%"};
function parseCents(s:string){
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(s.trim()))throw Error("invalid_money");
 const [whole,frac=""]=s.trim().split(".");return Number(whole)*100+Number(frac.padEnd(2,"0"));
}
const cad=(n:number)=>"CAD "+(n/100).toFixed(2);
export default function AccountingPayrollShadow({token,language,person,month,payDate,kind,onPrepared}:Props){
 const fa=language==="fa",t=(en:string,per:string)=>fa?per:en;
 const [cpp,setCpp]=useState(""),[ei,setEi]=useState(""),[history,setHistory]=useState("database"),[reference,setReference]=useState(""),[exemption,setExemption]=useState("");
 const [payCount,setPayCount]=useState(""),[lastPayDate,setLastPayDate]=useState(""),[values,setValues]=useState<Record<string,string>>({});
 const [taxMode,setTaxMode]=useState(""),[taxReference,setTaxReference]=useState(""),[taxSource,setTaxSource]=useState(""),[fedMode,setFedMode]=useState(""),[onMode,setOnMode]=useState(""),[fedClaim,setFedClaim]=useState(""),[onClaim,setOnClaim]=useState(""),[disabledDeps,setDisabledDeps]=useState(""),[under19,setUnder19]=useState(""),[extraTax,setExtraTax]=useState(""),[taxReviewed,setTaxReviewed]=useState(false);
 const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 const request=useRef<AbortController|null>(null);
 const [calculationPayload,setCalculationPayload]=useState<Record<string,unknown>|null>(null);
 useEffect(()=>{request.current?.abort();setCpp("");setEi("");setHistory("database");setReference("");setExemption("");setPayCount("");setLastPayDate("");setValues({});setTaxMode("");setTaxReference("");setTaxSource("");setFedMode("");setOnMode("");setFedClaim("");setOnClaim("");setDisabledDeps("");setUnder19("");setExtraTax("");setTaxReviewed(false);setConfirmed(false);setResult(null);setError("");setBusy(false);return()=>request.current?.abort()},[token,person,month,payDate]);
 const taxChanged=()=>{setTaxReviewed(false);setResult(null);setError("");};
 const changed=()=>{setConfirmed(false);setResult(null);setError("");};
 const applyStandard=()=>{setCpp("subject");setEi("subject");setExemption("");setTaxMode("full");setFedMode("basic");setOnMode("basic");setFedClaim("");setOnClaim("");setDisabledDeps("0");setUnder19("0");setExtraTax("0");setTaxReviewed(false);setConfirmed(false);setResult(null);setCalculationPayload(null);setError("");};
 const year=payDate.slice(0,4);
 const reviewedTaxReference=taxSource==="signed_forms"?"TD1 and TD1ON "+year+" - owner-reviewed signed forms retained":taxSource==="electronic_forms"?"TD1 and TD1ON "+year+" - owner-reviewed electronic forms retained":taxSource==="other"?taxReference.trim():"";
 const firstPayReference="Owner-attested first pay with this employer in "+year+"; preview only";
 const historyReference=history==="none"?firstPayReference:reference.trim();
 const selectHistory=(value:string)=>{setHistory(value);setReference("");changed();};
 const taxReady=taxMode==="contributions"||(taxMode==="full"&&taxReviewed&&reviewedTaxReference.length>=3&&fedMode&&onMode&&(fedMode==="basic"||fedClaim.trim())&&(onMode==="basic"||onClaim.trim())&&/^\d{1,2}$/.test(disabledDeps)&&/^\d{1,2}$/.test(under19)&&extraTax.trim());
 const ready=!!(taxReady&&token&&person&&month&&payDate&&cpp&&ei&&history&&(history==="database"||historyReference.length>=3)&&confirmed&&((cpp!=="exempt"&&ei!=="exempt")||exemption.trim().length>=3)&&(history==="database"||history==="none"||(payCount&&lastPayDate&&fields.every(([key])=>values[key]?.trim()))));
 const missing:string[]=[];
 if(!cpp||!ei)missing.push(t("Choose CPP and EI eligibility.","وضعیت مشمولیت CPP و EI را انتخاب کنید."));
 if((cpp==="exempt"||ei==="exempt")&&exemption.trim().length<3)missing.push(t("Enter the exemption reference.","مرجع معافیت را وارد کنید."));
 if(!history)missing.push(t("Choose the payroll history source.","منبع سابقه حقوق را انتخاب کنید."));
 if(history!=="database"&&historyReference.length<3)missing.push(t("Enter the reviewed payroll history reference.","مرجع سابقه بررسی‌شده را وارد کنید."));
 if(history==="prior"&&(!payCount||!lastPayDate||!fields.every(([key])=>values[key]?.trim())))missing.push(t("Complete the previous-pay amounts and dates.","مبالغ و تاریخ پرداخت‌های قبلی را کامل کنید."));
 if(!confirmed)missing.push(t("Confirm eligibility and actual payroll history.","شرایط مشمولیت و سابقه واقعی حقوق را تأیید کنید."));
 if(!taxMode)missing.push(t("Choose the calculation scope.","دامنه محاسبه را انتخاب کنید."));
 if(taxMode==="full"){
  if(!fedMode||!onMode||(fedMode==="explicit"&&!fedClaim.trim())||(onMode==="explicit"&&!onClaim.trim()))missing.push(t("Complete both TD1 claim selections.","اعتبارات هر دو فرم TD1 را مشخص کنید."));
  if(!/^\d{1,2}$/.test(disabledDeps)||!/^\d{1,2}$/.test(under19)||!extraTax.trim())missing.push(t("Enter dependant counts and additional tax; use zero only if applicable.","تعداد افراد تحت تکفل و مالیات اضافی را وارد کنید؛ فقط در صورت صحت صفر وارد کنید."));
  if(reviewedTaxReference.length<3)missing.push(t("Select the actual reviewed TD1/TD1ON source (or enter the other reference).","منبع واقعی TD1 و TD1ON بررسی‌شده را انتخاب کنید یا مرجع دیگر را وارد کنید."));
  if(!taxReviewed)missing.push(t("Confirm the reviewed tax profile after editing.","پس از ویرایش، پروفایل مالیاتی را تأیید کنید."));
 }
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
   const taxProfile=taxMode==="full"?{year:Number(payDate.slice(0,4)),reviewed:taxReviewed,ordinaryOption1Only:taxReviewed,reference:reviewedTaxReference,federalMode:fedMode,federalClaimCents:fedMode==="basic"?0:parseCents(fedClaim),ontarioMode:onMode,ontarioClaimCents:onMode==="basic"?0:parseCents(onClaim),disabledDependants:Number(disabledDeps),dependantsUnder19:Number(under19),additionalTaxCents:parseCents(extraTax)}:undefined;
   const payload={action:"shadow_calculate",profileId:person,month,payDate,kind,shadow:{cppStatus:cpp,eiStatus:ei,historyMode:history==="database"?"database":"manual",historyReference:history==="database"?undefined:historyReference,exemptionReference:exemption,historyReviewed:confirmed,regularCashOnly:confirmed,fullYearEligibility:confirmed,standardEmployerEi:confirmed,ytd:history==="database"?undefined:ytd,taxProfile}};
   const response=await fetch("/api/admin/access-manager/accounting/payroll-draft",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},cache:"no-store",signal:c.signal,body:JSON.stringify(payload)});
   const b=await response.json();
   if(!response.ok||b.status!=="shadow_only"||b.canFinalize!==false||(taxMode==="contributions"?(b.incomeTaxCents!==null||b.netPayCents!==null||b.craRemittanceCents!==null):b.verification!=="CRA_FORMULA_DERIVED_NOT_PDOC_VERIFIED"||![b.incomeTaxCents,b.netPayCents,b.craRemittanceCents,b.federalTaxCents,b.ontarioTaxCents,b.additionalTaxCents].every(n=>Number.isSafeInteger(n)&&n>=0)))throw Error(typeof b.error==="string"?b.error:"invalid_shadow_response");
   if(b.historySource!==(history==="database"?"supabase_readonly":"manual_preview"))throw Error("invalid_history_source");
   if(!c.signal.aborted){setCalculationPayload(payload);setResult(b);}
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"shadow_failed")}
  finally{if(!c.signal.aborted)setBusy(false)}
 }
 return <section style={{border:"1px solid #aaa",borderRadius:8,padding:12,margin:"12px 0",minWidth:0}}>
 <h4>{t("Automatic regular payroll — calculate and review","محاسبه و بازبینی خودکار حقوق عادی")}</h4>
 <p>{t("Calculation alone saves nothing. Standard monthly pay with stored YTD can prepare an unpaid draft. The first three recorded payments per employee/year need exact independent PDOC comparison.","محاسبه به تنهایی چیزی ذخیره نمی‌کند. حقوق عادی ماهانه با YTD مستند می‌تواند پیش‌نویس پرداخت‌نشده بسازد. سه پرداخت اول هر کارمند در هر سال به مقایسه مستقل PDOC نیاز دارد.")}</p>
 {!payDate?<p>{t("Choose the actual pay date above.","ابتدا تاریخ واقعی پرداخت را انتخاب کنید.")}</p>:<>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <div style={{background:"#f4f7f9",color:"#243746",borderRadius:8,padding:10,marginBottom:12}}>
 <strong>{t("Quick setup — ordinary monthly pay","تنظیم سریع — حقوق عادی ماهانه")}</strong>
 <p>{t("If applicable, select CPP/EI subject, basic TD1 claims, no eligible dependants and no additional withholding in one step. Review the actual forms and confirm below; these are not verified employee defaults.","در صورت تطابق با شرایط واقعی، مشمولیت CPP/EI، اعتبار پایه، بدون افراد تحت تکفل واجد شرایط و بدون مالیات اضافی را یکجا انتخاب کنید. فرم‌های واقعی را بررسی و در پایین تأیید کنید؛ این موارد اطلاعات تأییدشده کارمند نیستند.")}</p>
 <button type="button" onClick={applyStandard}>{t("Select ordinary-pay settings","انتخاب تنظیمات حقوق عادی")}</button>
 </div>
 <label>CPP<select style={field} value={cpp} onChange={e=>{setCpp(e.target.value);changed()}}><option value="">—</option><option value="subject">{t("Pensionable","مشمول")}</option><option value="exempt">{t("Exempt — documented","معاف — مستند")}</option></select></label>
 <label>EI<select style={field} value={ei} onChange={e=>{setEi(e.target.value);changed()}}><option value="">—</option><option value="subject">{t("Insurable","مشمول")}</option><option value="exempt">{t("Exempt — documented","معاف — مستند")}</option></select></label>
 {(cpp==="exempt"||ei==="exempt")&&<label>{t("Exemption reference (no sensitive identifiers)","مرجع معافیت (بدون اطلاعات محرمانه)")}<input style={field} maxLength={200} value={exemption} onChange={e=>{setExemption(e.target.value);changed()}}/></label>}
 <label>{t("Payroll history for pay-date year","سابقه حقوق در سال تاریخ پرداخت")}<select style={field} value={history} onChange={e=>selectHistory(e.target.value)}><option value="">—</option><option value="database">{t("Read stored history from Supabase (recommended)","خواندن سوابق ثبت‌شده از Supabase (پیشنهادی)")}</option><option value="none">{t("First payment this year — calculate preview (zero prior YTD)","اولین پرداخت سال — پیش‌نمایش با سابقه قبلی صفر")}</option><option value="prior">{t("Manual preview: enter prior payroll records","پیش‌نمایش دستی: ورود سوابق قبلی")}</option></select></label>
 {history==="prior"&&<>
 <label>{t("Number of prior pay periods","تعداد دوره‌های پرداخت قبلی")}<input style={field} inputMode="numeric" value={payCount} onChange={e=>{setPayCount(e.target.value);changed()}}/></label>
 <label>{t("Last pay date","آخرین تاریخ پرداخت")}<input style={field} type="date" value={lastPayDate} onChange={e=>{setLastPayDate(e.target.value);changed()}}/></label>
 {fields.map(([key,en,per])=><label key={key}>{t(en,per)} (CAD)<input style={field} inputMode="decimal" value={values[key]??""} onChange={e=>{setValues(v=>({...v,[key]:e.target.value}));changed()}}/></label>)}
 <p>{t("Prior employer CPP and CPP2 are assumed equal to employee contributions only in this standard preview. Enter zero explicitly where applicable.","در این پیش‌نمایش استاندارد، CPP و CPP2 قبلی کارفرما برابر سهم کارمند فرض می‌شوند. صفر را در صورت نیاز صریح وارد کنید.")}</p></>}
 {history==="database"?<p>{t("The server reads this worker’s reviewed opening and recorded payroll. If no opening exists, it blocks calculation rather than assuming zero. Manual preview remains separate.","سرور سوابق ثبت‌شده همین کارمند را می‌خواند. در نبود سابقه افتتاحیه، محاسبه متوقف می‌شود و صفر فرض نمی‌شود. پیش‌نمایش دستی جداست.")}</p>:history==="none"?<p><strong>{t("First-payment preview only.","فقط پیش‌نمایش اولین پرداخت.")}</strong> {t("Select this only if this employer has made no previous payroll payments to this employee in the pay-date year. Nothing is saved. Confirm below.","فقط اگر همین کارفرما در سال تاریخ پرداخت هیچ حقوق قبلی به این کارمند نپرداخته است، این گزینه را انتخاب کنید. چیزی ذخیره نمی‌شود. در پایین تأیید کنید.")}</p>:<label>{t("Reviewed YTD source reference","مرجع سوابق سال جاری")}<input style={field} maxLength={200} value={reference} onChange={e=>{setReference(e.target.value);changed()}}/></label>}
 <label><input type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);setResult(null)}}/> {t("I reviewed this employer's actual YTD records and confirm ordinary regular cash pay, unchanged full-year CPP/EI eligibility, standard employer EI, no bonus, non-cash benefit, leave, overtime, or other adjustment.","سوابق واقعی امسال این کارفرما را بررسی کرده‌ام و پرداخت عادی نقدی، وضعیت ثابت مشمولیت CPP/EI، سهم استاندارد EI و نبود پاداش، مزایای غیرنقدی، مرخصی، اضافه‌کاری یا تعدیلات دیگر را تأیید می‌کنم.")}</label>
 <label>{t("Calculation scope","دامنه محاسبه")}<select style={field} value={taxMode} onChange={e=>{setTaxMode(e.target.value);taxChanged()}}><option value="">—</option><option value="contributions">{t("Contributions only","فقط کسورات بیمه‌ای")}</option><option value="full">{t("Ordinary pay with income tax","حقوق عادی همراه مالیات درآمد")}</option></select></label>
 {taxMode==="full"&&<>
 <label>{t("Federal TD1 claim","اعتبار فرم TD1 فدرال")}<select style={field} value={fedMode} onChange={e=>{setFedMode(e.target.value);taxChanged()}}><option value="">—</option><option value="basic">{t("Basic personal amount only (income-adjusted)","فقط اعتبار پایه متناسب با درآمد")}</option><option value="explicit">{t("Reviewed total claim (including zero)","مجموع اعتبار تأییدشده (از جمله صفر)")}</option></select></label>
 {fedMode==="explicit"&&<label>TD1 total (CAD)<input style={field} inputMode="decimal" value={fedClaim} onChange={e=>{setFedClaim(e.target.value);taxChanged()}}/></label>}
 <label>{t("Ontario TD1ON claim","اعتبار فرم TD1ON")}<select style={field} value={onMode} onChange={e=>{setOnMode(e.target.value);taxChanged()}}><option value="">—</option><option value="basic">{t("Basic personal amount only","فقط اعتبار پایه")}</option><option value="explicit">{t("Reviewed total claim (including zero)","مجموع اعتبار تأییدشده (از جمله صفر)")}</option></select></label>
 {onMode==="explicit"&&<label>TD1ON total (CAD)<input style={field} inputMode="decimal" value={onClaim} onChange={e=>{setOnClaim(e.target.value);taxChanged()}}/></label>}
 <label>{t("Eligible disabled dependants (Ontario reduction)","افراد تحت تکفل دارای معلولیت واجد شرایط")}<input style={field} inputMode="numeric" placeholder="0 if none" value={disabledDeps} onChange={e=>{setDisabledDeps(e.target.value);taxChanged()}}/></label>
 <label>{t("Eligible dependants under 19 (Ontario reduction)","افراد تحت تکفل زیر ۱۹ سال واجد شرایط")}<input style={field} inputMode="numeric" placeholder="0 if none" value={under19} onChange={e=>{setUnder19(e.target.value);taxChanged()}}/></label>
 <label>{t("Additional withholding requested per pay (CAD)","مالیات اضافی درخواستی هر دوره (دلار کانادا)")}<input style={field} inputMode="decimal" placeholder="0 if none" value={extraTax} onChange={e=>{setExtraTax(e.target.value);taxChanged()}}/></label>
 <label>{t("TD1 / TD1ON source — "+year,"منبع فرم‌های مالیاتی TD1 / TD1ON — "+year)}<select style={field} value={taxSource} onChange={e=>{setTaxSource(e.target.value);setTaxReference("");taxChanged()}}><option value="">{t("Select actual source","منبع واقعی را انتخاب کنید")}</option><option value="signed_forms">{t("Signed TD1 and TD1ON forms retained","فرم‌های امضاشده TD1 و TD1ON موجود است")}</option><option value="electronic_forms">{t("Completed electronic TD1 and TD1ON retained","فرم‌های الکترونیکی تکمیل‌شده موجود است")}</option><option value="other">{t("Other reviewed reference","مرجع بررسی‌شده دیگر")}</option></select></label>
 {taxSource==="other"&&<label>{t("Actual reference (no sensitive identifiers)","مرجع واقعی (بدون شناسه محرمانه)")}<input style={field} maxLength={200} value={taxReference} onChange={e=>{setTaxReference(e.target.value);taxChanged()}}/></label>}
 <p>{t("Choose the source you actually have. Selecting a source does not verify the forms; review and confirm below.","منبعی را که واقعاً در اختیار دارید انتخاب کنید. انتخاب منبع به معنای اعتبارسنجی فرم‌ها نیست؛ بررسی و تأیید در پایین لازم است.")}</p>
 <label><input type="checkbox" checked={taxReviewed} onChange={e=>{setTaxReviewed(e.target.checked);setResult(null)}}/> {t("Reviewed tax profile for pay-date year. Ordinary Option 1 only: no other tax deductions/credits, pension or union deductions, claim-code E, bonus, retroactive pay, or special cases.","پروفایل مالیاتی سال پرداخت را بررسی کردم. فقط حقوق عادی Option 1؛ بدون سایر کسورات یا اعتبارات، سهم بازنشستگی یا اتحادیه، کد E، پاداش، حقوق معوق یا وضعیت خاص.")}</label>
 </>}
 {!ready&&!busy&&<div role="status" style={{margin:"10px 0"}}><strong>{t("Before calculating, complete:","قبل از محاسبه تکمیل کنید:")}</strong><ul>{missing.map(item=><li key={item}>{item}</li>)}</ul></div>}
 <button type="button" disabled={!ready||busy} onClick={()=>void calculate()} style={{width:"100%",minHeight:44}}>{busy?t("Calculating…","در حال محاسبه…"):t("Calculate payroll & deductions","محاسبه حقوق و کسورات")}</button>
 </fieldset>
 {error&&<p role="alert">{t("Preview blocked: ","پیش‌نمایش مسدود شد: ")}{error==="payroll_opening_required"?t("No reviewed opening is recorded in Supabase. Open the opening YTD section above and import the actual record. If you truly have no previous payments this year, select the explicit first-pay preview in the history field instead; it cannot save a payroll.","سابقه افتتاحیه بررسی‌شده در Supabase ثبت نشده است. بخش افتتاحیه YTD بالا را باز کنید و سند واقعی را وارد کنید. فقط اگر واقعاً پرداخت قبلی در این سال نداشته‌اید، پیش‌نمایش اولین پرداخت را در منوی سابقه انتخاب کنید؛ این حالت حقوق ثبت نمی‌کند."):error}</p>}
 {error==="payroll_opening_required"&&<div style={{border:"1px solid #aaa",borderRadius:8,padding:12,marginTop:8}}>
 <strong>{t("Choose how to continue","روش ادامه را انتخاب کنید")}</strong>
 <p>{t("If this is genuinely the first payment of the year, switch to first-payment preview. Your tax selections are kept; you must confirm the zero history before calculating. To save payroll later, import the actual documented opening above.","اگر واقعاً اولین پرداخت سال است، پیش‌نمایش اولین پرداخت را انتخاب کنید. تنظیمات مالیاتی حفظ می‌شود؛ قبل از محاسبه باید سابقه صفر را تأیید کنید. برای ثبت حقوق، سند واقعی افتتاحیه را در بخش بالا وارد کنید.")}</p>
 <button type="button" disabled={busy} onClick={()=>selectHistory("none")}>{t("Choose first-payment preview (no prior payments)","انتخاب پیش‌نمایش اولین پرداخت (بدون پرداخت قبلی)")}</button>
 <button type="button" disabled={busy} onClick={()=>selectHistory("prior")}>{t("Enter prior payments for preview","ورود پرداخت‌های قبلی برای پیش‌نمایش")}</button>
 </div>}
 {result&&<div role="status"><p>{result.historySource==="supabase_readonly"?t("Stored YTD · revision ","سوابق Supabase · نسخه ")+result.historyVersion:t("Manual preview only","فقط پیش‌نمایش دستی")} · {t("Prior pay periods","دوره‌های قبلی")}: {result.priorPayCount}</p><p><strong>{result.rateSetId} · {t("Not PDOC-validated","اعتبارسنجی PDOC انجام نشده")}</strong></p><p>{t("Gross","ناخالص")}: {cad(result.grossCents)} · {t("CPP exemption","معافیت CPP")}: {cad(result.periodExemptionCents)}</p>
 <table style={{width:"100%"}}><thead><tr><th></th><th>{t("Employee","کارمند")}</th><th>{t("Employer","کارفرما")}</th></tr></thead><tbody>{([["CPP",result.cppCents,result.employerCppCents],["CPP2",result.cpp2Cents,result.employerCpp2Cents],["EI",result.eiCents,result.employerEiCents]] as const).map(([label,a,b])=><tr key={label}><th>{label}</th><td>{cad(a)}</td><td>{cad(b)}</td></tr>)}<tr><th>{t("Total","جمع")}</th><td>{cad(result.employeeContributionsCents)}</td><td>{cad(result.employerContributionsCents)}</td></tr></tbody></table>
 {result.incomeTaxCents!==null&&result.netPayCents!==null&&result.craRemittanceCents!==null&&<><p>{t("Federal tax (rounded display)","مالیات فدرال (نمایش گرد شده)")}: {cad(result.federalTaxCents??0)} · {t("Ontario tax (rounded display)","مالیات انتاریو (نمایش گرد شده)")}: {cad(result.ontarioTaxCents??0)}</p><p>{t("Combined withholding","مالیات مجموع")}: {cad(result.incomeTaxCents)} · {t("Estimated net pay","خالص حقوق آزمایشی")}: {cad(result.netPayCents)} · {t("Estimated CRA liability","بدهی آزمایشی CRA")}: {cad(result.craRemittanceCents)}</p></>}
 {result.operational&&calculationPayload?<AccountingPayrollPrepare key={result.operational.calculationHash} token={token} language={language} month={month} plan={result.operational} payload={calculationPayload} onPrepared={onPrepared}/>:<p>{t("Preview only: this result cannot save a payroll. For automatic preparation, use documented stored YTD and supported eligibility.","فقط پیش‌نمایش: این نتیجه حقوق ثبت نمی‌کند. برای تهیه خودکار از YTD مستند و شرایط مشمولیت پشتیبانی‌شده استفاده کنید.")}</p>}</div>}
 </>}
 </section>;
}
