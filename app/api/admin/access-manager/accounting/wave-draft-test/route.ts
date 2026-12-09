import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const endpoint="https://gql.waveapps.com/graphql/public";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
type TypeRef={kind:string;name:string|null;ofType?:TypeRef|null};
type Field={name:string;description?:string|null;defaultValue?:string|null;type:TypeRef};
type SchemaType={name:string;kind:string;inputFields?:Field[]|null;enumValues?:{name:string}[]|null};
const typeFields="kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } }";
const base=(t:TypeRef):TypeRef=>t.ofType?base(t.ofType):t;
async function requestWave(token:string,query:string,variables:Record<string,unknown>={}){
 const r=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({query,variables}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("wave_http_"+r.status);
 return r.json();
}
async function read(token:string,query:string,variables:Record<string,unknown>={}){
 const b=await requestWave(token,query,variables);
 if(b?.errors?.length||!b?.data)throw Error("wave_read_rejected");return b.data;
}
async function company(token:string){
 const data=await read(token,"query DraftTestBusiness { businesses(page: 1, pageSize: 10) { edges { node { id name } } } }");
 const rows=data?.businesses?.edges;
 if(!Array.isArray(rows))throw Error("wave_response_invalid");
 const matches=rows.map((x:any)=>x?.node).filter((x:any)=>typeof x?.id==="string"&&typeof x?.name==="string"&&x.name.trim().toLowerCase()==="linkoteq");
 if(matches.length!==1)throw Error("linkoteq_business_not_unique");
 return {id:matches[0].id as string,name:matches[0].name as string};
}
async function readType(token:string,name:string):Promise<SchemaType>{
 const d=await read(token,"query DraftTestType($name:String!) { __type(name:$name) { name kind inputFields { name description defaultValue type { "+typeFields+" } } enumValues { name } } }",{name});
 if(!d?.__type||d.__type.name!==name)throw Error("draft_schema_unverified");
 return d.__type;
}
function requiredSupported(fields:Field[],input:Record<string,unknown>){
 if(fields.some(f=>f.type.kind==="NON_NULL"&&f.defaultValue==null&&!Object.prototype.hasOwnProperty.call(input,f.name)))throw Error("draft_required_fields_unsupported");
}
function decimal(field:Field,value:number){
 const t=base(field.type);
 if(t.kind!=="SCALAR")throw Error("draft_schema_unverified");
 if(t.name==="Decimal"||t.name==="String")return value===1?"1":"0.01";
 if(t.name==="Float"||(t.name==="Int"&&Number.isInteger(value)))return value;
 throw Error("draft_amount_type_unsupported");
}
async function invoiceInput(token:string,businessId:string,customerId:string,productId:string){
 const data=await read(token,"query DraftTestSchema { __schema { mutationType { fields { name description args { name type { "+typeFields+" } } } } } }");
 const mutation=data?.__schema?.mutationType?.fields?.find((x:any)=>x.name==="invoiceCreate");
 const arg=mutation?.args?.find((x:any)=>x.name==="input");
 if(!arg||base(arg.type).name!=="InvoiceCreateInput"||mutation.args.length!==1)throw Error("draft_schema_unverified");
 const schema=await readType(token,"InvoiceCreateInput"),fields=schema.inputFields;
 if(!Array.isArray(fields))throw Error("draft_schema_unverified");
 const field=(name:string)=>fields.find(f=>f.name===name);
 const items=field("items");
 if(!field("businessId")||!field("customerId")||!items||!base(items.type).name)throw Error("draft_schema_unverified");
 const itemType=await readType(token,base(items.type).name!);const itemFields=itemType.inputFields;
 if(!Array.isArray(itemFields))throw Error("draft_schema_unverified");
 const itemField=(n:string)=>itemFields.find(f=>f.name===n);
 const q=itemField("quantity"),price=itemField("unitPrice");
 if(!itemField("productId")||!q||!price)throw Error("draft_amount_override_unverified");
 const item:Record<string,unknown>={productId,quantity:decimal(q,1),unitPrice:decimal(price,0.01)};
 if(itemField("description"))item.description="Linkoteq API WRITE TEST - DO NOT SEND";
 requiredSupported(itemFields,item);
 const input:Record<string,unknown>={businessId,customerId,items:[item]};
 const status=field("status");
 if(status&&base(status.type).kind==="ENUM"&&base(status.type).name){
  const enumType=await readType(token,base(status.type).name!);
  const draft=enumType.enumValues?.find(x=>x.name==="DRAFT");
  if(!draft)throw Error("draft_status_unverified");
  input.status=draft.name;
 }else if(!/\bcreat(?:e|es|ing)\s+(?:a\s+|an\s+)?draft\s+invoice\b|\binvoice\s+(?:is\s+)?created\s+as\s+(?:a\s+)?draft\b/i.test(mutation.description??"")){
  throw Error("draft_status_unverified");
 }
 if(field("memo"))input.memo="Linkoteq API WRITE TEST - DO NOT SEND";
 else if(field("title"))input.title="Linkoteq API WRITE TEST - DO NOT SEND";
 else throw Error("draft_test_label_unverified");
 if(field("disableCreditCardPayments"))input.disableCreditCardPayments=true;
 if(field("disableBankPayments"))input.disableBankPayments=true;
 requiredSupported(fields,input);
 return input;
}
async function selection(token:string,businessId:string,kind:"customers"|"products",page:number,id:string){
 const d=await read(token,"query DraftTestSelection($id:ID!,$page:Int!) { business(id:$id) { id "+kind+"(page:$page,pageSize:50) { edges { node { id name } } } } }",{id:businessId,page});
 if(d?.business?.id!==businessId||!Array.isArray(d.business[kind]?.edges)||!d.business[kind].edges.some((x:any)=>x?.node?.id===id&&typeof x.node.name==="string"))throw Error("draft_selection_unverified");
}
const safe=(e:unknown)=>{const m=e instanceof Error?e.message:"wave_unavailable";return /^(wave_http_\d{3}|wave_read_rejected|wave_response_invalid|linkoteq_business_not_unique|draft_[a-z_]+)$/.test(m)?m:"wave_unavailable"};
export async function GET(request:NextRequest){
 try{
  const {db}=await requireAccountingOwner(request.headers.get("authorization"));
  const token=process.env.WAVE_ACCESS_TOKEN?.trim();if(!token)return json({error:"not_configured"},503);
  let business;try{business=await company(token)}catch(e){return json({error:safe(e)},502)}
  const r=await db.from("accounting_wave_write_tests").select("state,invoice_id,invoice_status,created_at").eq("wave_business_id",business.id).maybeSingle();
  if(r.error)throw Error("test_status_unavailable");
  return json({business,test:r.data??null});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
export async function POST(request:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(request.headers.get("authorization"));
  const token=process.env.WAVE_ACCESS_TOKEN?.trim();if(!token)return json({error:"not_configured"},503);
  let b:any;try{const raw=await request.text();if(raw.length>4096)throw Error();b=JSON.parse(raw)}catch{return json({error:"invalid_test"},400)}
  if(!b||b.confirmation!=="CREATE ONE DRAFT TEST"||typeof b.businessId!=="string"||typeof b.customerId!=="string"||typeof b.productId!=="string"||!b.customerId||!b.productId||b.customerId.length>300||b.productId.length>300||![b.customerPage,b.productPage].every(n=>Number.isInteger(n)&&n>=1&&n<=100))return json({error:"invalid_test"},400);
  let business,input;
  try{
   business=await company(token);if(b.businessId!==business.id)return json({error:"business_changed"},409);
   await selection(token,business.id,"customers",b.customerPage,b.customerId);
   await selection(token,business.id,"products",b.productPage,b.productId);
   input=await invoiceInput(token,business.id,b.customerId,b.productId);
  }catch(e){return json({error:safe(e),mutationAttempted:false},502)}
  const reserved=await db.from("accounting_wave_write_tests").insert({wave_business_id:business.id,actor_id:user.id,customer_id:b.customerId,product_id:b.productId}).select("id").single();
  if(reserved.error){if(reserved.error.code==="23505")return json({error:"test_already_reserved_do_not_retry"},409);throw Error("test_reservation_failed")}
  if(!reserved.data?.id)throw Error("test_reservation_failed");
  let state="uncertain",invoiceId:string|null=null,invoiceStatus:string|null=null;
  try{
   const response=await requestWave(token,"mutation LinkoteqSingleDraftTest($input: InvoiceCreateInput!) { invoiceCreate(input:$input) { didSucceed invoice { id status } } }",{input});
   const r=response?.data?.invoiceCreate;
   if(typeof r?.invoice?.id==="string")invoiceId=r.invoice.id;
   if(typeof r?.invoice?.status==="string")invoiceStatus=r.invoice.status;
   if(!response?.errors?.length&&r?.didSucceed===true&&invoiceId&&invoiceStatus?.toUpperCase()==="DRAFT")state="draft_verified";
   else if(invoiceId)state="unexpected_status";
   else if(!response?.errors?.length&&r?.didSucceed===false)state="rejected";
  }catch{/* Uncertain provider outcome: never retry automatically. */}
  const final=await db.from("accounting_wave_write_tests").update({state,invoice_id:invoiceId,invoice_status:invoiceStatus,finished_at:new Date().toISOString()}).eq("id",reserved.data.id).eq("state","reserved").select("id").single();
  if(final.error||!final.data)return json({error:"outcome_not_persisted_do_not_retry",mutationAttempted:true},502);
  return json({state,invoiceId,invoiceStatus,mutationAttempted:true,sent:false,paymentInitiated:false},state==="draft_verified"?201:502);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
