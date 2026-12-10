import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
export async function POST(req:NextRequest){
 try{const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));
 const raw=await req.text();if(raw.length>6000)return json({error:"invalid_request"},400);
 let b:any;try{b=JSON.parse(raw)}catch{return json({error:"invalid_request"},400)}
 if(!uuid.test(b?.profileId??"")||b.confirm!==true||typeof b.reason!=="string"||b.reason.trim().length<3||b.reason.length>500)return json({error:"confirmation_required"},400);
 if(b.action==="amend"){
  if(!uuid.test(b.versionId??"")||!/^\d{4}-\d{2}-\d{2}$/.test(b.start??"")||!["annual_salary","hourly","contract_fee"].includes(b.basis)||!Number.isSafeInteger(b.amountCents)||b.amountCents<=0)return json({error:"invalid_amendment"},400);
  const r=await db.rpc("accounting_amend_contract",{p_actor:user.id,p_profile:b.profileId,p_version:b.versionId,p_start:b.start,p_basis:b.basis,p_amount:b.amountCents,p_reason:b.reason.trim()});
  if(r.error)return json({error:r.error.message},409);
  return json({status:"amended",versionId:r.data});
 }
 if(!["stop","reject"].includes(b.action)||b.profileId===user.id||typeof b.email!=="string")return json({error:"invalid_employee_action"},400);
 const p=await db.from("profiles").select("email").eq("id",b.profileId).maybeSingle();
 if(p.error||!p.data||p.data.email?.toLowerCase()!==b.email.trim().toLowerCase())return json({error:"employee_identity_mismatch"},409);
 const r=await db.rpc("accounting_employee_lifecycle",{p_actor:user.id,p_profile:b.profileId,p_action:b.action,p_reason:b.reason.trim()});
 if(r.error)return json({error:r.error.message},409);
 const state=b.action==="stop"?"stopped":"rejected";
 if(r.data?.state!==state)return json({error:"employee_state_unconfirmed"},503);
 // Supabase Auth ban is an independent step; retrying the same confirmed action is safe.
 const ban=await db.auth.admin.updateUserById(b.profileId,{ban_duration:"876000h",app_metadata:{role:"inactive_employee",user_type:"inactive_employee"}});
 if(ban.error)return json({status:state,internalRevoked:true,authBanConfirmed:false,deletedEntries:r.data.deletedEntries,error:"auth_ban_unconfirmed_retry_same_action"},503);
 return json({status:state,internalRevoked:true,authBanConfirmed:true,deletedEntries:r.data.deletedEntries,externalGithubRevoked:false});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
