import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
import {monthlySalaryGross} from "@/lib/command-center/accounting/ledger";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const monthPattern=/^[0-9]{4}-(0[1-9]|1[0-2])$/;
const datePattern=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
export async function GET(request:NextRequest){
 try{
  const {db}=await requireAccountingOwner(request.headers.get("authorization"));
  const profile=request.nextUrl.searchParams.get("profileId")??"",month=request.nextUrl.searchParams.get("month")??"";
  if(!uuid.test(profile)||!monthPattern.test(month))return json({error:"invalid_period"},400);
  const start=month+"-01",next=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10);
  const end=new Date(new Date(next+"T00:00:00Z").getTime()-86400000).toISOString().slice(0,10);
  const [w,t,a]=await Promise.all([
   db.from("payroll_workers").select("id,employment_kind,classification_reviewed,province_of_employment,start_date,end_date,active,payroll_compensation_versions(id,effective_from,effective_to,basis,annual_salary_cents,hourly_rate_cents,contract_fee_cents)").eq("profile_id",profile).maybeSingle(),
   db.from("time_entries").select("id,work_date,duration_minutes",{count:"exact"}).eq("user_id",profile).gte("work_date",start).lt("work_date",next).order("work_date").order("id").limit(1000),
   db.from("payroll_time_approvals").select("id,source_snapshot,approved_entry_ids,approved_minutes").eq("profile_id",profile).eq("period_start",start).maybeSingle()
  ]);
  if(w.error)throw Error("payroll_worker_read_failed");
  if(a.error)throw Error("payroll_approval_read_failed");
  if(t.error||!t.data||t.count!==t.data.length||t.data.some(x=>!Number.isSafeInteger(x.duration_minutes)||x.duration_minutes<0))throw Error("payroll_time_read_failed");
  const minutes=t.data.reduce((n,x)=>n+x.duration_minutes,0);
  const tuple=(x:{id:string;work_date:string;duration_minutes:number})=>[x.id,x.work_date,x.duration_minutes];
  const approval=a.data;
  const approved=!!approval&&Array.isArray(approval.source_snapshot)&&JSON.stringify(approval.source_snapshot.map(tuple))===JSON.stringify(t.data.map(tuple));
  const approvalStatus=approval?(approved?"approved":"stale"):"not_approved";
  const approvedMinutes=approved?Number(approval!.approved_minutes):null;

  if(!w.data)return json({worker:null,compensation:null,entries:t.data,rawMinutes:minutes,approvalStatus,approvedMinutes,approvedEntryIds:approved?approval!.approved_entry_ids:[],grossPreviewCents:null});
  const worker=w.data,versions=worker.payroll_compensation_versions.filter((x:{effective_from:string;effective_to:string|null})=>x.effective_from<=start&&(!x.effective_to||x.effective_to>=end));
  const comp=versions.length===1&&worker.active&&worker.classification_reviewed&&worker.province_of_employment==="ON"&&worker.start_date<=start&&(!worker.end_date||worker.end_date>=end)?versions[0]:null;
  let grossPreviewCents:number|null=null;
  if(comp&&comp.basis==="annual_salary"&&Number.isSafeInteger(comp.annual_salary_cents)&&comp.annual_salary_cents>0)grossPreviewCents=monthlySalaryGross(comp.annual_salary_cents);
  else if(comp&&comp.basis==="hourly"&&Number.isSafeInteger(comp.hourly_rate_cents)&&comp.hourly_rate_cents>0)grossPreviewCents=Math.round((approvedMinutes??minutes)*comp.hourly_rate_cents/60);
  return json({worker:{id:worker.id,employment_kind:worker.employment_kind,start_date:worker.start_date},compensation:comp,entries:t.data,rawMinutes:minutes,approvalStatus,approvedMinutes,approvedEntryIds:approved?approval!.approved_entry_ids:[],grossPreviewCents});
 }catch(e){const r=commandCenterError(e);const code=e instanceof Error?e.message:"";const safe=["accounting_preview_disabled","accounting_service_key_missing","accounting_project_not_verified","accounting_grant_unavailable","payroll_worker_read_failed","payroll_approval_read_failed","payroll_time_read_failed"];return json({error:safe.includes(code)?code:r.error},r.status)}
}
export async function POST(request:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(request.headers.get("authorization"));
  let b:any;try{const raw=await request.text();if(raw.length>262144)throw Error();b=JSON.parse(raw)}catch{return json({error:"invalid_request"},400)}
  if(b?.action==="approve_time"){
   if(!uuid.test(b.profileId??"")||!monthPattern.test(b.month??"")||b.reviewed!==true||!Array.isArray(b.snapshot)||b.snapshot.length>1000||!Array.isArray(b.selected)||b.selected.length>1000||b.selected.some((x:unknown)=>typeof x!=="string"||!uuid.test(x)))return json({error:"invalid_approval"},400);
   const approval=await db.rpc("accounting_approve_monthly_time",{p_actor:user.id,p_profile:b.profileId,p_start:b.month+"-01",p_snapshot:b.snapshot,p_selected:b.selected});
   if(approval.error){if(["timesheet_changed","approval_revision_required","worker_not_configured","invalid_approval","invalid_selection","invalid_time"].includes(approval.error.message))return json({error:approval.error.message},409);throw Error("approval_failed")}
   return json({id:approval.data,status:"approved"},201);
  }
  if(!b||!uuid.test(b.profileId??"")||!datePattern.test(b.start??"")||!["full_time","part_time","contractor"].includes(b.kind)||!["annual_salary","hourly","contract_fee"].includes(b.basis)||!Number.isSafeInteger(b.amountCents)||b.amountCents<=0||b.amountCents>100000000000||b.classificationReviewed!==true)return json({error:"invalid_compensation"},400);
  const r=await db.rpc("accounting_set_initial_compensation",{p_actor:user.id,p_profile:b.profileId,p_kind:b.kind,p_start:b.start,p_basis:b.basis,p_amount:b.amountCents});
  if(r.error){if(r.error.message==="worker_already_configured")return json({error:"worker_already_configured"},409);if(r.error.message==="invalid_compensation")return json({error:"invalid_compensation"},400);throw Error("configuration_failed")}
  return json({workerId:r.data,status:"configured"},201);
 }catch(e){const r=commandCenterError(e);const code=e instanceof Error?e.message:"";const safe=["accounting_preview_disabled","accounting_service_key_missing","accounting_project_not_verified","accounting_grant_unavailable","payroll_worker_read_failed","payroll_approval_read_failed","payroll_time_read_failed"];return json({error:safe.includes(code)?code:r.error},r.status)}
}
