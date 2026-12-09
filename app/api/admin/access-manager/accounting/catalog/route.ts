import {NextRequest,NextResponse} from "next/server";
import {requireCommandCenterOwner,commandCenterError} from "@/lib/command-center/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const actions=["add_account","archive_account","restore_account","add_template","archive_template","restore_template"];
export async function GET(request:NextRequest){
 try{
  const {supabase}=await requireCommandCenterOwner(request.headers.get("authorization"));
  const {data,error,count}=await supabase.from("accounting_transaction_templates").select("id,code,label,debit_account_id,credit_account_id,tax_mode,is_active",{count:"exact"}).order("label").limit(1000);
  if(error||!data||count!==data.length)throw Error("catalog_unavailable");
  return json({templates:data});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
export async function POST(request:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(request.headers.get("authorization"));
  const raw=await request.text();if(raw.length>8192)return json({error:"invalid_catalog"},400);
  let b;try{b=JSON.parse(raw)}catch{return json({error:"invalid_catalog"},400)}
  if(!b||!actions.includes(b.action)||!b.data||typeof b.data!=="object"||Array.isArray(b.data))return json({error:"invalid_catalog"},400);
  const r=await db.rpc("accounting_manage_catalog",{p_actor:user.id,p_action:b.action,p_data:b.data});
  if(r.error){if(["invalid_catalog","system_account_required","active_template_reference"].includes(r.error.message))return json({error:r.error.message},409);if(r.error.code==="23505")return json({error:"duplicate_code"},409);if(r.error.code==="22P02")return json({error:"invalid_catalog"},400);throw Error("catalog_write_failed")}
  return json({id:r.data,status:"saved"},201);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
