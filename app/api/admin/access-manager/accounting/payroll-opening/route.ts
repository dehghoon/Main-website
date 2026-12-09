import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
import {identifyAttachment} from "@/lib/command-center/accounting/attachment";
import {buildOpeningEvent,MAX_OPENING_EVIDENCE_BYTES,OPENING_BUCKET} from "@/lib/command-center/accounting/payroll-engine/opening";
import {readPayrollHistory} from "@/lib/command-center/accounting/payroll-engine/ytd-storage";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
export async function POST(request:NextRequest){
 try{
  const {user,db}=await requireAccountingOwner(request.headers.get("authorization"));
  const len=Number(request.headers.get("content-length")??0);
  if(len>MAX_OPENING_EVIDENCE_BYTES+65536)return json({error:"evidence_too_large"},413);
  let b:any,file:FormDataEntryValue|null;
  try{const f=await request.formData();const payload=f.get("payload");file=f.get("evidence");if(typeof payload!=="string"||payload.length>12000||f.getAll("payload").length!==1||f.getAll("evidence").length!==1)throw Error();b=JSON.parse(payload)}catch{return json({error:"invalid_opening_request"},400)}
  if(!b||!uuid.test(b.profileId??"")||b.reviewed!==true||b.confirmImport!==true||typeof b.reference!=="string"||b.reference.trim().length<3||b.reference.length>200||!(file instanceof File)||file.type!=="application/pdf"||file.size<5||file.size>MAX_OPENING_EVIDENCE_BYTES)return json({error:"invalid_opening_request"},400);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(identifyAttachment(bytes)!=="application/pdf")return json({error:"invalid_evidence_pdf"},415);
  const digest=hash(bytes);
  const w=await db.from("payroll_workers").select("id,classification_reviewed,employment_kind,province_of_employment,active").eq("profile_id",b.profileId).maybeSingle();
  if(w.error)throw Error("payroll_worker_unavailable");
  if(!w.data?.active||!w.data.classification_reviewed||w.data.province_of_employment!=="ON"||!["full_time","part_time"].includes(w.data.employment_kind))return json({error:"reviewed_employee_required"},409);
  let plan:ReturnType<typeof buildOpeningEvent>;
  try{plan=buildOpeningEvent(w.data.id,b.payDate,b.ytd,b.incomeTaxCents,digest,new Date().toISOString().slice(0,10));}
  catch(e){return json({error:e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:"invalid_opening"},400)}
  const {event,objectPath}=plan;
  const history=await readPayrollHistory(db,user.id,w.data.id,event.year);
  if(history.events.length>0){
   const old=history.events[0];const {sequence,...existing}=old;
   if(old.kind!=="OPENING"||JSON.stringify(existing.amounts)!==JSON.stringify(event.amounts)){
    // Compare amounts by named fields, not JSONB key order.
    if(old.kind!=="OPENING"||Object.entries(event.amounts).some(([k,v])=>old.amounts[k as keyof typeof old.amounts]!==v))return json({error:"opening_conflict"},409);
   }
   if(old.id!==event.id||old.sourceHash!==digest||old.payDate!==event.payDate||old.payCount!==event.payCount)return json({error:"opening_conflict"},409);
  }
  const bucket=db.storage.from(OPENING_BUCKET);
  const uploaded=await bucket.upload(objectPath,bytes,{contentType:"application/pdf",upsert:false,cacheControl:"0"});
  // Read back and hash even on a successful upload; retry safely if already stored.
  const stored=await bucket.download(objectPath);
  if(stored.error||!stored.data||stored.data.size!==bytes.length||hash(new Uint8Array(await stored.data.arrayBuffer()))!==digest)throw Error(uploaded.error?"opening_evidence_upload_failed":"opening_evidence_verification_failed");
  const r=await db.rpc("accounting_import_payroll_opening",{p_actor:user.id,p_worker:w.data.id,p_year:event.year,p_pay_date:b.payDate,p_reference:b.reference.trim(),p_path:objectPath,p_event:event});
  if(r.error){if(["opening_conflict","idempotency_conflict"].includes(r.error.message))return json({error:"opening_conflict"},409);return json({error:"opening_import_unconfirmed"},503);}
  const after=await readPayrollHistory(db,user.id,w.data.id,event.year);
  if(!after.state.openingVerified||after.events[0]?.id!==event.id||after.events[0]?.sourceHash!==digest||r.data?.event?.id!==event.id||typeof r.data?.replayed!=="boolean")throw Error("opening_import_unconfirmed");
  return json({status:"opening_recorded",year:event.year,version:after.state.version,replayed:r.data.replayed,canFinalize:false},r.data.replayed?200:201);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
