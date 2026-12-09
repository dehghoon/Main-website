import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const endpoint="https://gql.waveapps.com/graphql/public";
type Node={id:string;name:string};
const collections={
 accounts:"accounts",customers:"customers",products:"products",invoices:"invoices"
} as const;
type Collection=keyof typeof collections;
async function wave(token:string,query:string,variables:Record<string,unknown>={}){
 const response=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({query,variables}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("wave_http_"+response.status);
 const body=await response.json();
 if(body?.errors?.length||!body?.data)throw Error("wave_query_rejected");
 return body.data;
}
function nodes(value:any):Node[]{
 const edges=value?.edges;
 if(!Array.isArray(edges)||!edges.every((e:any)=>typeof e?.node?.id==="string"&&typeof e?.node?.name==="string"))throw Error("wave_response_invalid");
 return edges.map((e:any)=>({id:e.node.id,name:e.node.name}));
}
async function linkoteq(token:string){
 // Exact company name selected by the owner; never fall back to another business.
 const result=await wave(token,"query LinkoteqBusiness { businesses(page: 1, pageSize: 10) { edges { node { id name } } } }");
 const matches=nodes(result.businesses).filter(b=>b.name.trim().toLowerCase()==="linkoteq");
 if(matches.length!==1)throw Error("linkoteq_business_not_unique");
 return matches[0];
}
async function readCollection(token:string,business:Node,kind:Collection,page:number){
 const field=collections[kind];
 // Fixed query shapes. Invoices have an invoice number rather than a name.
 const fields=kind==="invoices"?"id invoiceNumber status":"id name";
 const data=await wave(token,"query LinkoteqRead($id: ID!, $page: Int!) { business(id: $id) { id "+field+"(page: $page, pageSize: 50) { edges { node { "+fields+" } } } } }",{id:business.id,page});
 if(data?.business?.id!==business.id)throw Error("wave_business_mismatch");
 const edges=data.business[field]?.edges;
 if(!Array.isArray(edges)||edges.length>50||!edges.every((e:any)=>typeof e?.node?.id==="string"&&(kind==="invoices"?typeof e.node.invoiceNumber==="string"&&typeof e.node.status==="string":typeof e.node.name==="string")))throw Error("wave_response_invalid");
 return edges.map((e:any)=>kind==="invoices"?{id:e.node.id,name:e.node.invoiceNumber,status:e.node.status}:{id:e.node.id,name:e.node.name});
}
function safeError(e:unknown){
 const m=e instanceof Error?e.message:"wave_unavailable";
 return /^(wave_http_\d{3}|wave_query_rejected|wave_response_invalid|wave_business_mismatch|linkoteq_business_not_unique)$/.test(m)?m:"wave_unavailable";
}
export async function GET(request:NextRequest){
 try{
  const {db}=await requireAccountingOwner(request.headers.get("authorization"));
  const token=process.env.WAVE_ACCESS_TOKEN?.trim();
  if(!token)return json({error:"not_configured"},503);
  const action=request.nextUrl.searchParams.get("action")??"status";
  let business:Node;
  try{business=await linkoteq(token)}catch(e){return json({error:safeError(e)},502)}
  if(action==="status")return json({business,readVerified:true,writeVerified:false});
  if(action==="capabilities"){
   try{
    const data=await wave(token,"query LinkoteqCapabilities { __schema { mutationType { fields { name } } } }");
    const fields=data?.__schema?.mutationType?.fields;
    if(!Array.isArray(fields))throw Error("wave_response_invalid");
    const allowed=["invoiceCreate","invoiceApprove","invoiceSend","accountCreate","moneyTransactionCreate","customerCreate","productCreate","journalTransactionCreate"];
    return json({business,availableMutationNames:fields.filter((f:any)=>allowed.includes(f?.name)).map((f:any)=>f.name),writeVerified:false,note:"Schema presence is not permission or plan verification."});
   }catch(e){return json({error:safeError(e)},502)}
  }
  if(action==="mapping"){
   const [a,m]=await Promise.all([db.from("accounting_accounts").select("id,code,name").eq("is_active",true).eq("is_postable",true).order("code").limit(1000),db.from("accounting_wave_mappings").select("account_id,wave_account_id").eq("wave_business_id",business.id).limit(1000)]);
   if(a.error||m.error)throw Error("wave_mapping_read_failed");
   return json({business,localAccounts:a.data??[],mappings:m.data??[],writeVerified:false});
  }
  if(!Object.prototype.hasOwnProperty.call(collections,action))return json({error:"invalid_action"},400);
  const page=Number(request.nextUrl.searchParams.get("page")??"1");
  if(!Number.isSafeInteger(page)||page<1||page>100)return json({error:"invalid_page"},400);
  try{const records=await readCollection(token,business,action as Collection,page);return json({business,records,page,pageSize:50,mayHaveMore:records.length===50,writeVerified:false})}catch(e){return json({error:safeError(e)},502)}
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
export async function POST(request:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(request.headers.get("authorization"));
  const token=process.env.WAVE_ACCESS_TOKEN?.trim();
  if(!token)return json({error:"not_configured"},503);
  let b:any;try{const raw=await request.text();if(raw.length>4096)throw Error();b=JSON.parse(raw)}catch{return json({error:"invalid_request"},400)}
  if(b?.action!=="save_mapping"||b.reviewed!==true||typeof b.localAccountId!=="string"||!/^[0-9a-f-]{36}$/i.test(b.localAccountId)||typeof b.waveAccountId!=="string"||!b.waveAccountId||b.waveAccountId.length>300||!Number.isSafeInteger(b.page)||b.page<1||b.page>100)return json({error:"invalid_mapping"},400);
  let business:Node,accounts:Awaited<ReturnType<typeof readCollection>>;
  try{business=await linkoteq(token);accounts=await readCollection(token,business,"accounts",b.page)}catch(e){return json({error:safeError(e)},502)}
  if(b.businessId!==business.id||!accounts.some(a=>a.id===b.waveAccountId))return json({error:"mapping_target_not_verified"},409);
  const result=await db.rpc("accounting_save_wave_mapping",{p_actor:user.id,p_account:b.localAccountId,p_business:business.id,p_wave_account:b.waveAccountId});
  if(result.error){if(["mapping_conflict","invalid_account"].includes(result.error.message))return json({error:result.error.message},409);throw Error("mapping_save_failed")}
  return json({status:"mapping_saved",writeVerified:false},201);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
