import {NextRequest,NextResponse} from "next/server";
import {accountingHeaders as headers,requireAccountingOwner} from "@/lib/command-center/accounting/server";
import {LINKOTEQ_WAVE_BUSINESS_ID,readLinkoteqWave,validateInvoiceDraft,invoiceInput,waveRequest} from "@/lib/command-center/accounting/wave";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const table="accounting_wave_invoice_drafts";
const enabled=()=>process.env.WAVE_DRAFT_WRITE_ENABLED==="true";
export async function GET(req:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));
  let wave:Awaited<ReturnType<typeof readLinkoteqWave>>;
  try{wave=await readLinkoteqWave()}catch(e){
   const code=e instanceof Error?e.message:"";
   const allowed=["wave_not_configured","wave_http_error","wave_response_unverified","wave_business_mismatch","wave_account_pagination_required"];
   return json({error:allowed.includes(code)?code:"wave_connection_failed"},502);
  }
  const local=await db.from("accounting_accounts").select("id,code,name,account_class").eq("is_active",true).eq("is_postable",true).order("code");
  const mapping=await db.from("accounting_wave_mappings").select("account_id,wave_account_id,verified_at,consolidation_reason").eq("wave_business_id",LINKOTEQ_WAVE_BUSINESS_ID);
  const drafts=await db.from(table).select("*").eq("created_by",user.id).order("created_at",{ascending:false}).limit(100);
  if(local.error||mapping.error||drafts.error)return json({error:"wave_local_storage_unavailable"},503);
  return json({...wave,localAccounts:local.data,mappings:mapping.data,drafts:drafts.data,writeEnabled:enabled()&&wave.verified.customers&&wave.verified.products&&wave.verified.invoices,invoiceCoverage:"returned_page_only"});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
export async function POST(req:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));
  const raw=await req.text();if(raw.length>16000)return json({error:"invalid_request"},400);
  let b:any;try{b=JSON.parse(raw)}catch{return json({error:"invalid_request"},400)}
  if(b?.action==="map"){
   if(!uuid.test(b.accountId??"")||typeof b.waveAccountId!=="string")return json({error:"invalid_mapping"},400);
   const wave=await readLinkoteqWave();
   if(!wave.accounts.some((a:any)=>a.id===b.waveAccountId))return json({error:"wave_account_not_verified"},400);
   if(b.confirm!==true)return json({error:"mapping_confirmation_required"},400);
   const reason=typeof b.reason==="string"?b.reason.trim():"";
   if(reason.length>500)return json({error:"invalid_mapping"},400);
   const r=await db.rpc("accounting_confirm_wave_mapping",{p_actor:user.id,p_account:b.accountId,p_wave_account:b.waveAccountId,p_consolidate:b.consolidate===true,p_reason:reason});
   if(r.error){
    const allowed=["invalid_mapping","local_account_not_verified","mapping_conflict","consolidation_confirmation_required","incompatible_consolidation","forbidden"];
    return json({error:allowed.includes(r.error.message)?r.error.message:"mapping_unavailable"},r.error.message==="forbidden"?403:409);
   }
   return r.data==="mapped"?json({status:"mapped"}):json({error:"mapping_unavailable"},503);
  }
  if(b?.action==="draft"){
   const d=validateInvoiceDraft(b.payload);if(!d||!uuid.test(b.key??"")||b.confirmNoTax!==true)return json({error:"invalid_draft"},400);
   const wave=await readLinkoteqWave();
   if(!wave.customers.some((c:any)=>c.id===d.customerId)||!wave.products.some((p:any)=>p.id===d.productId))return json({error:"customer_or_product_not_verified"},400);
   const previous=await db.from(table).select("*").eq("created_by",user.id).eq("request_key",b.key).maybeSingle();
   if(previous.error)return json({error:"draft_lookup_failed"},503);
   if(previous.data){const p=validateInvoiceDraft(previous.data.payload);return JSON.stringify(p)===JSON.stringify(d)?json({draft:previous.data}):json({error:"idempotency_conflict"},409)}
   const r=await db.from(table).insert({created_by:user.id,request_key:b.key,payload:d,wave_invoice_number:"LT-"+b.key.toUpperCase()}).select("*").single();
   return r.error?json({error:"draft_save_unconfirmed"},409):json({draft:r.data},201);
  }
  if(!uuid.test(b?.id??""))return json({error:"invalid_draft_id"},400);
  const row=await db.from(table).select("*").eq("id",b.id).eq("created_by",user.id).maybeSingle();
  if(row.error||!row.data)return json({error:"draft_unavailable"},404);
  const d=row.data;
  if(b.action==="approve"&&b.confirm===true){
   const r=await db.from(table).update({status:"approved",approved_at:new Date().toISOString()}).eq("id",d.id).eq("created_by",user.id).eq("status","draft").select("id").maybeSingle();
   return !r.error&&r.data?json({status:"approved"}):json({error:"approval_conflict"},409);
  }
  if(b.action==="transfer"&&b.confirm===true){
   if(!enabled())return json({error:"wave_write_disabled"},403);
   if(d.status!=="approved")return json({error:"transfer_not_allowed"},409);
   const payload=validateInvoiceDraft(d.payload);if(!payload)return json({error:"invalid_stored_draft"},409);
   const wave=await readLinkoteqWave();
   if(!wave.customers.some((c:any)=>c.id===payload.customerId)||!wave.products.some((p:any)=>p.id===payload.productId))return json({error:"customer_or_product_not_verified"},409);
   if(!wave.verified.invoices)return json({error:"wave_invoice_read_unverified"},409);
   if(wave.invoices.some((i:any)=>i.invoiceNumber===d.wave_invoice_number))return json({error:"invoice_number_already_visible"},409);
   // Atomic compare-and-set. A lost response or interrupted worker NEVER retries.
   const claim=await db.from(table).update({status:"sending",transfer_started_at:new Date().toISOString()}).eq("id",d.id).eq("created_by",user.id).eq("status","approved").select("id").maybeSingle();
   if(claim.error||!claim.data)return json({error:"transfer_claim_failed"},409);
   try{
    const data=await waveRequest("mutation LinkoteqDraft($input:InvoiceCreateInput!){invoiceCreate(input:$input){didSucceed inputErrors{code message} invoice{id invoiceNumber status}}}",{input:invoiceInput(payload,d.wave_invoice_number)});
    const r=data.invoiceCreate,i=r?.invoice;
    if(r?.didSucceed!==true||r?.inputErrors?.length||i?.status!=="DRAFT"||i?.invoiceNumber!==d.wave_invoice_number||typeof i?.id!=="string")throw Error("unverified");
    const saved=await db.from(table).update({status:"transferred",wave_invoice_id:i.id,transferred_at:new Date().toISOString()}).eq("id",d.id).eq("created_by",user.id).eq("status","sending").select("id").maybeSingle();
    if(saved.error||!saved.data)throw Error("local_result_unconfirmed");
    return json({status:"transferred",invoiceNumber:i.invoiceNumber,waveStatus:"DRAFT"});
   }catch{
    await db.from(table).update({status:"uncertain"}).eq("id",d.id).eq("created_by",user.id).eq("status","sending");
    return json({error:"transfer_uncertain_do_not_retry"},409);
   }
  }
  if(b.action==="reconcile"&&["sending","uncertain"].includes(d.status)){
   const wave=await readLinkoteqWave();
   if(!wave.verified.invoices)return json({error:"wave_invoice_read_unverified"},409);
   const hits=wave.invoices.filter((i:any)=>i.invoiceNumber===d.wave_invoice_number);
   // Number match alone is insufficient for financial reconciliation. No state reset.
   return json({status:"manual_review_required",matches:hits,coverage:"returned_page_only",retryAllowed:false});
  }
  return json({error:"invalid_action"},400);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
