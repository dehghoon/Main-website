import { NextRequest,NextResponse } from "next/server";
import {createHash} from "node:crypto";
import {renderPayrollStatement} from "@/lib/command-center/accounting/pay-statement";
import { requireAccountingOwner,accountingHeaders as headers } from "@/lib/command-center/accounting/server";
import { commandCenterError } from "@/lib/command-center/server";
import { buildEmployeePayrollDraft,monthlySalaryGross } from "@/lib/command-center/accounting/ledger";
import { calculateRegularContributionShadow } from "@/lib/command-center/accounting/payroll-engine/contributions";
import { calculateRegularTaxShadow } from "@/lib/command-center/accounting/payroll-engine/regular-tax";
import { readPayrollHistory } from "@/lib/command-center/accounting/payroll-engine/ytd-storage";
import {prepareRegularCalculation,checkPdoc,digest,deductionKeys} from "@/lib/command-center/accounting/payroll-engine/operation";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const integer=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<=100000000000;
export async function POST(request:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(request.headers.get("authorization"));
  let b:any;try{const raw=await request.text();if(raw.length>16000)throw Error();b=JSON.parse(raw)}catch{return json({error:"invalid_request"},400)}
  const automatic=b?.action==="automatic_prepare";
  const shadow=b?.action==="shadow_calculate"||automatic;
  if(!b||!uuid.test(b.profileId??"")||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month??"")||!/^\d{4}-\d{2}-\d{2}$/.test(b.payDate??"")||!["full_time","part_time"].includes(b.kind)||(!shadow&&(b.reviewed!==true||typeof b.reference!=="string"||!b.reference.trim()||b.reference.length>200)))return json({error:"invalid_payroll_draft"},400);
  const payDate=new Date(b.payDate+"T00:00:00Z");if(!Number.isFinite(payDate.getTime())||payDate.toISOString().slice(0,10)!==b.payDate||b.payDate<b.month+"-01")return json({error:"invalid_pay_date"},400);
  const fields=["incomeTaxCents","cppCents","cpp2Cents","eiCents","employerCppCents","employerCpp2Cents","employerEiCents"];
  if(!shadow&&fields.some(k=>!integer(b[k])))return json({error:"deductions_required"},400);
  const [person,time,worker,approval,review,settings]=await Promise.all([
   db.from("profiles").select("id,full_name").eq("id",b.profileId).maybeSingle(),
   db.from("time_entries").select("id,work_date,duration_minutes",{count:"exact"}).eq("user_id",b.profileId).gte("work_date",b.month+"-01").lt("work_date",new Date(Date.UTC(Number(b.month.slice(0,4)),Number(b.month.slice(5,7)),1)).toISOString().slice(0,10)).order("work_date").order("id").limit(1000),
   db.from("payroll_workers").select("id,employment_kind,classification_reviewed,province_of_employment,start_date,end_date,active,payroll_compensation_versions(effective_from,effective_to,basis,annual_salary_cents,hourly_rate_cents)").eq("profile_id",b.profileId).maybeSingle(),
   db.from("payroll_time_approvals").select("id,source_snapshot,approved_entry_ids,approved_minutes").eq("profile_id",b.profileId).eq("period_start",b.month+"-01").maybeSingle(),
   db.from("timesheet_manager_review_events").select("approval_id").eq("profile_id",b.profileId).eq("period_start",b.month+"-01").eq("action","approve").maybeSingle(),
   db.from("employee_payroll_settings").select("pay_schedule,tax_profile,cpp_status,ei_status,exemption_reference").eq("profile_id",b.profileId).maybeSingle()
  ]);
  if(person.error||time.error||!person.data||!time.data||time.count!==time.data.length||time.data.some(t=>!Number.isSafeInteger(t.duration_minutes)||t.duration_minutes<0))throw Error("payroll_source_unavailable");
  if(worker.error||approval.error||review.error||settings.error)throw Error("payroll_agreement_unavailable");
  const start=b.month+"-01",end=new Date(Date.UTC(Number(b.month.slice(0,4)),Number(b.month.slice(5,7)),0)).toISOString().slice(0,10);
  const w=worker.data;
  const agreements=w?.payroll_compensation_versions.filter((x:{effective_from:string;effective_to:string|null})=>x.effective_from<=start&&(!x.effective_to||x.effective_to>=end))??[];
  if(!w||!w.active||!w.classification_reviewed||w.province_of_employment!=="ON"||w.employment_kind!==b.kind||w.start_date>start||(w.end_date&&w.end_date<end)||agreements.length!==1||!["annual_salary","hourly"].includes(agreements[0].basis))return json({error:"saved_agreement_required"},409);
  const tuple=(x:{id:string;work_date:string;duration_minutes:number})=>[x.id,x.work_date,x.duration_minutes];
  const snapshot=approval.data;
  if(!snapshot||!review.data||review.data.approval_id!==snapshot.id)return json({error:"manager_approval_required"},409);
  if(settings.data?.pay_schedule==="semimonthly_first_16")return json({error:"semimonthly_not_enabled"},409);
  if(b.useSavedProfile===true){
   if(!shadow||!settings.data?.tax_profile||settings.data.tax_profile.year!==payDate.getUTCFullYear()||!settings.data.cpp_status||!settings.data.ei_status)return json({error:"employee_tax_profile_required"},409);
   const expected=new Date(Date.UTC(Number(b.month.slice(0,4)),Number(b.month.slice(5,7)),1)).toISOString().slice(0,10);
   if(b.payDate!==expected||settings.data.pay_schedule!=="monthly_first")return json({error:"saved_pay_schedule_required"},409);
   b.shadow={...b.shadow,cppStatus:settings.data.cpp_status,eiStatus:settings.data.ei_status,exemptionReference:settings.data.exemption_reference??"",taxProfile:settings.data.tax_profile};
  }
  if(!snapshot||!Array.isArray(snapshot.source_snapshot)||JSON.stringify(snapshot.source_snapshot.map(tuple))!==JSON.stringify(time.data.map(tuple))||!Array.isArray(snapshot.approved_entry_ids))return json({error:"current_time_approval_required"},409);
  const minutes=Number(snapshot.approved_minutes);
  const selected=new Set(snapshot.approved_entry_ids);
  if(!Number.isSafeInteger(minutes)||minutes<0||selected.size!==snapshot.approved_entry_ids.length||time.data.filter(t=>selected.has(t.id)).length!==selected.size||time.data.filter(t=>selected.has(t.id)).reduce((n,t)=>n+t.duration_minutes,0)!==minutes)return json({error:"invalid_time_approval"},409);
  const agreement=agreements[0],rate=agreement.basis==="annual_salary"?agreement.annual_salary_cents:agreement.hourly_rate_cents;
  if(!integer(rate)||rate<=0||(b.basis!==undefined&&b.basis!==agreement.basis)||(b.annualSalaryCents!==undefined&&(agreement.basis!=="annual_salary"||b.annualSalaryCents!==rate)))return json({error:"saved_agreement_required"},409);
  if(agreement.basis==="hourly"&&(!Number.isSafeInteger(minutes*rate)||minutes===0))return json({error:"no_payable_hourly_draft"},409);
  const gross=agreement.basis==="annual_salary"?monthlySalaryGross(rate):Math.round(minutes*rate/60);

  // The shadow action uses the same verified agreement and approved time as the existing draft path.
  // Stored YTD is read only from the worker resolved by the server. Manual input is explicitly a preview, not evidence.
  let automaticPlan:ReturnType<typeof prepareRegularCalculation>|null=null;
  let pdocReview:ReturnType<typeof checkPdoc>=null;
  if(shadow){
   try{
    const s=b.shadow;
    if(s?.historyMode!==undefined&&!["manual","database"].includes(s.historyMode))return json({error:"invalid_history_mode"},400);
    let historySource:"manual_preview"|"supabase_readonly"="manual_preview",historyVersion:number|null=null;
    let ytd=s?.ytd,historyReference=s?.historyReference,priorRecorded=0;
    if(s?.historyMode==="database"){
     if(s.ytd!==undefined||s.historyReference!==undefined||!uuid.test(w.id??""))return json({error:"invalid_database_history_request"},400);
     if(s.historyReviewed!==true)return json({error:"history_review_required"},400);
     let stored:Awaited<ReturnType<typeof readPayrollHistory>>;
     try{stored=await readPayrollHistory(db,user.id,w.id,payDate.getUTCFullYear());}
     catch{return json({error:"payroll_history_unavailable"},503);}
     if(!stored.state.openingVerified)return json({error:"payroll_opening_required"},409);
     if(stored.state.activePeriodKeys.includes(b.month))return json({error:"payroll_period_already_recorded"},409);
     ytd=stored.state.ytd;
     historyVersion=stored.state.version;
     priorRecorded=stored.events.filter(e=>e.kind==="PAY"&&stored.state.activePeriodKeys.includes(e.periodKey??"")).length;
     historyReference="Supabase YTD revision "+historyVersion;
     historySource="supabase_readonly";
    }
    const input:Parameters<typeof calculateRegularContributionShadow>[0]={payDate:b.payDate,frequency:"monthly",province:"ON",grossCents:gross,cppStatus:s?.cppStatus,eiStatus:s?.eiStatus,exemptionReference:s?.exemptionReference,historyReference,historyReviewed:s?.historyReviewed,regularCashOnly:s?.regularCashOnly,fullYearEligibility:s?.fullYearEligibility,standardEmployerEi:s?.standardEmployerEi,ytd};
    const result=s?.taxProfile===undefined?calculateRegularContributionShadow(input):calculateRegularTaxShadow(input,s.taxProfile);
    if(historySource==="supabase_readonly"&&historyVersion!==null&&s.taxProfile!==undefined&&s.cppStatus==="subject"&&s.eiStatus==="subject"){
     const sourceHash=digest([b.profileId,b.month,agreement.basis,rate,minutes,time.data.map(tuple),snapshot.approved_entry_ids]);
     automaticPlan=prepareRegularCalculation(input,s.taxProfile,w.id,b.month,historyVersion,sourceHash,priorRecorded);
    }
    if(!automatic)return json({...result,historySource,historyVersion,priorPayCount:ytd?.payCount,operational:automaticPlan?{calculationHash:automaticPlan.calculationHash,pdocRequired:automaticPlan.pdocRequired,priorRecorded:automaticPlan.priorRecorded}:null});
    if(!automaticPlan||b.confirmPrepare!==true||b.calculationHash!==automaticPlan.calculationHash)return json({error:"reviewed_current_calculation_required"},409);
    pdocReview=checkPdoc(automaticPlan.pdocRequired,automaticPlan.event.amounts,b.pdoc??null);
    for(const k of deductionKeys)b[k]=automaticPlan.event.amounts[k];
    b.reference=pdocReview?"Owner PDOC check: "+pdocReview.reference:"Engine calculation; owner approved";
    b.reviewed=true;
   }catch(e){const error=e instanceof Error?e.message:"invalid_shadow_input";return json({error:/^[a-z_]+$/.test(error)?error:"invalid_shadow_input"},400);}
  }
  let result:ReturnType<typeof buildEmployeePayrollDraft>;
  try{result=buildEmployeePayrollDraft({kind:b.kind,grossCents:gross,date:b.payDate,direct:false,deductions:{incomeTaxCents:b.incomeTaxCents,cppCents:b.cppCents,cpp2Cents:b.cpp2Cents,eiCents:b.eiCents,employerCppCents:b.employerCppCents,employerCpp2Cents:b.employerCpp2Cents,employerEiCents:b.employerEiCents,source:automatic?"LINKOTEQ_REVIEWED_ENGINE":"CRA_PDOC",taxYear:payDate.getUTCFullYear(),reference:b.reference}})}catch{return json({error:"invalid_payroll_amounts"},400)}
  const action=automatic?"prepare_both":b.action??"pdf";
  if(!["pdf","save_journal","prepare_both"].includes(action))return json({error:"invalid_action"},400);
  const employeeName=person.data.full_name;
  async function saveJournal(){
   // Stable per employee/pay month; changed amounts require an explicit correction workflow.
   const hex=createHash("sha256").update("linkoteq-payroll-draft-v1:"+b.profileId+":"+b.month).digest("hex");
   const key=hex.slice(0,8)+"-"+hex.slice(8,12)+"-4"+hex.slice(13,16)+"-8"+hex.slice(17,20)+"-"+hex.slice(20,32);
   if(automaticPlan){
    const saved=await db.rpc("accounting_prepare_regular_pay",{p_actor:user.id,p_worker:w!.id,p_year:automaticPlan.event.year,p_expected:automaticPlan.version,p_event:automaticPlan.event,p_pdoc:pdocReview,p_journal_key:key,p_description:"Payroll draft "+b.month+" / "+employeeName+" (owner-reviewed Linkoteq engine)"});
    if(saved.error){if(["regular_operation_conflict","idempotency_conflict","previous_pay_unconfirmed","stale_ytd_version","regular_annual_limit","pdoc_comparison_required","pdoc_amount_mismatch","duplicate_or_out_of_order_pay","period_locked"].includes(saved.error.message))return {conflict:true as const,id:null,error:saved.error.message};throw Error("payroll_operation_unconfirmed");}
    if(!saved.data||!uuid.test(saved.data.journalId??"")||saved.data.eventId!==automaticPlan.event.id||typeof saved.data.paid!=="boolean")throw Error("payroll_draft_save_failed");
    return {conflict:false as const,id:saved.data.journalId as string};
   }
   const saved=await db.rpc("accounting_save_journal_draft",{p_actor:user.id,p_key:key,p_date:b.payDate,p_description:"Payroll draft "+b.month+" / "+employeeName+" (owner-entered CRA amounts)",p_lines:result.journal.lines.map(l=>({code:l.accountCode,debit:l.debitCents,credit:l.creditCents}))});
   if(saved.error){if(saved.error.message==="idempotency_conflict")return {conflict:true as const,id:null};throw Error("payroll_draft_save_failed")}
   if(typeof saved.data!=="string"||!uuid.test(saved.data))throw Error("payroll_draft_save_failed");
   return {conflict:false as const,id:saved.data};
  }
  if(action==="save_journal"){
   const saved=await saveJournal();
   if(saved.conflict)return json({error:("error" in saved?saved.error:undefined)??"payroll_draft_exists_with_different_values"},409);
   return json({id:saved.id,status:"draft",posted:false},201);
  }
  const bytes=await renderPayrollStatement({employeeName,period:b.month,payDate:b.payDate,employment:b.kind==="full_time"?"Full-time employee":"Part-time employee",basis:agreement.basis==="annual_salary"?"Annual salary":"Hourly rate",rateCents:rate,approvedMinutes:minutes,grossCents:result.grossCents,incomeTaxCents:b.incomeTaxCents,cppCents:b.cppCents,cpp2Cents:b.cpp2Cents,eiCents:b.eiCents,employerCppCents:b.employerCppCents,employerCpp2Cents:b.employerCpp2Cents,employerEiCents:b.employerEiCents,netCents:result.netCents,reference:b.reference,review:automatic?(pdocReview?"Owner-attested PDOC comparison matched":"Linkoteq engine; owner reviewed"):"Owner-entered CRA PDOC amounts; not independently verified"});
  let journalHeaders:Record<string,string>={};
  if(action==="prepare_both"){
   const saved=await saveJournal();
   if(saved.conflict)return json({error:("error" in saved?saved.error:undefined)??"payroll_draft_exists_with_different_values"},409);
   journalHeaders={"X-Linkoteq-Journal-Draft-Id":saved.id,"X-Linkoteq-Payroll-Status":"draft",...(automaticPlan?{"X-Linkoteq-Payroll-Event-Id":automaticPlan.event.id}:{})};
  }
  return new NextResponse(new Uint8Array(bytes).buffer,{headers:{...headers,...journalHeaders,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="linkoteq-pay-statement-draft.pdf"'}});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
