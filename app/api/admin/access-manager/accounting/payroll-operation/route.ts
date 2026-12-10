import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(request:NextRequest){
 try{
  const {user,db}=await requireAccountingOwner(request.headers.get("authorization"));
  let b:any;try{const raw=await request.text();if(raw.length>4000)throw Error();b=JSON.parse(raw)}catch{return json({error:"invalid_request"},400)}
  if(!b||!uuid.test(b.profileId??"")||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month??"")||!["status","issue","record_paid"].includes(b.action))return json({error:"invalid_request"},400);
  const w=await db.from("payroll_workers").select("id,classification_reviewed,employment_kind,province_of_employment").eq("profile_id",b.profileId).maybeSingle();
  if(w.error||!w.data||!w.data.classification_reviewed||w.data.province_of_employment!=="ON"||!["full_time","part_time"].includes(w.data.employment_kind))return json({error:"reviewed_employee_required"},409);
  if(b.action==="status"){
   const r=await db.rpc("accounting_regular_pay_status",{p_actor:user.id,p_worker:w.data.id,p_period:b.month});
   if(r.error)return json({error:"payroll_status_unavailable"},503);
   return json({operation:r.data??null});
  }
  if(b.action==="issue"){
   if(b.confirmIssue!==true||!uuid.test(b.eventId??""))return json({error:"issue_confirmation_required"},400);
   const r=await db.rpc("accounting_issue_payable",{p_actor:user.id,p_worker:w.data.id,p_period:b.month,p_event:b.eventId});
   if(r.error)return json({error:["prepared_payment_mismatch","manager_approval_required","legacy_payment_review_required","future_issue_date","period_locked","invalid_payroll_journal","payroll_journal_mismatch"].includes(r.error.message)?r.error.message:"issue_unconfirmed"},409);
   if(r.data?.issued!==true||r.data.eventId!==b.eventId)return json({error:"issue_unconfirmed"},503);
   return json({status:"payable_issued",...r.data,posted:true,waveTransferred:false,transferInitiated:false});
  }
  if(!["1010","1030"].includes(b.bankCode)||b.confirmPaid!==true||!uuid.test(b.eventId??"")||typeof b.actualDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.actualDate)||!Number.isSafeInteger(b.netCents)||b.netCents<0||typeof b.reference!=="string"||b.reference.trim().length<3||b.reference.length>200)return json({error:"actual_payment_evidence_required"},400);
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  if(b.actualDate>today)return json({error:"future_payment"},400);
  const r=await db.rpc("accounting_settle_payable",{p_actor:user.id,p_worker:w.data.id,p_period:b.month,p_event:b.eventId,p_date:b.actualDate,p_net:b.netCents,p_reference:b.reference.trim(),p_bank:b.bankCode});
  if(r.error)return json({error:["prepared_payment_mismatch","regular_operation_conflict","stale_ytd_version","issue_payable_first","payment_date_review_required","period_locked","legacy_payment_review_required"].includes(r.error.message)?r.error.message:"payment_record_unconfirmed"},409);
  if(r.data?.paid!==true||r.data.eventId!==b.eventId)return json({error:"payment_record_unconfirmed"},503);
  return json({status:"manual_payment_recorded",...r.data,transferInitiated:false,posted:true,waveTransferred:false});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
