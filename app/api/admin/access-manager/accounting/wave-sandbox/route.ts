import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
import {sandboxConfig,inspectSandbox,sandboxPayload,submitSandbox,sandboxName} from "@/lib/command-center/accounting/wave-sandbox";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
const table="accounting_wave_sandbox_attempts";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
const safe=(e:unknown)=>{const s=e instanceof Error?e.message:"";return ["sandbox_must_be_separate","sandbox_business_mismatch","sandbox_accounting_mode_unverified","sandbox_accounts_unverified","sandbox_output_schema_unverified","sandbox_http_unverified","sandbox_response_unverified","invalid_sandbox_test"].includes(s)?s:"sandbox_unavailable"};
export async function GET(req:NextRequest){
 try{
  const {db}=await requireAccountingOwner(req.headers.get("authorization"));
  try{const c=sandboxConfig();if(!c)return json({configured:false,financialWrites:0});
  const info=await inspectSandbox(c);const a=await db.from(table).select("external_id,state,test_date,anchor_id,expense_id").eq("business_id",c.id).maybeSingle();
  if(a.error)return json({error:"sandbox_attempt_status_unavailable"},503);
  return json({configured:true,...info,attempt:a.data,financialWrites:0});
  }catch(e){return json({error:safe(e)},409)}
 }catch(e){const r=commandCenterError(e);return json({error:r.error},{status:r.status})}
}
export async function POST(req:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));
  const raw=await req.text();if(raw.length>4000)return json({error:"invalid_sandbox_test"},400);
  let b:any;try{b=JSON.parse(raw)}catch{return json({error:"invalid_sandbox_test"},400)}
  if(b?.confirm!==true||b?.businessName!==sandboxName||typeof b.anchor!=="string"||typeof b.expense!=="string"||b.anchor===b.expense)return json({error:"sandbox_confirmation_required"},400);
  try{
   const c=sandboxConfig();if(!c)return json({error:"sandbox_not_configured"},409);
   const info=await inspectSandbox(c);
   const date=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const payload=sandboxPayload(c,info.accounts,b.anchor,b.expense,date,crypto.randomUUID());
   // A durable unique claim precedes every external write. No retry even on ambiguous response.
   const claim=await db.from(table).insert({business_id:c.id,external_id:payload.externalId,actor_id:user.id,anchor_id:b.anchor,expense_id:b.expense,test_date:date}).select("external_id").single();
   if(claim.error||claim.data?.external_id!==payload.externalId)return json({error:"sandbox_attempt_exists_or_claim_unconfirmed_do_not_retry"},409);
   let state:string;
   try{state=await submitSandbox(c,payload)}catch{state="uncertain"}
   const saved=await db.from(table).update({state}).eq("business_id",c.id).eq("external_id",payload.externalId).eq("state","sending").select("external_id").maybeSingle();
   if(saved.error||!saved.data)return json({error:"sandbox_result_unconfirmed_do_not_retry",externalId:payload.externalId},409);
   return json({state,externalId:payload.externalId,ledgerVerified:false,productionWrites:0,retryAllowed:false});
  }catch(e){return json({error:safe(e)},409)}
 }catch(e){const r=commandCenterError(e);return json({error:r.error},{status:r.status})}
}
