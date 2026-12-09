import {NextRequest,NextResponse} from "next/server";
import {accountingHeaders as headers,requireAccountingOwner} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function failure(e:unknown){const r=commandCenterError(e);return json({error:r.error},r.status)}
export async function GET(request:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(request.headers.get("authorization"));
  const r=await db.from("accounting_documents").select("id,document_date,description,currency,status,created_at,accounting_lines(debit_cents,credit_cents),accounting_attachments(id,original_filename,review_status,upload_state)").eq("created_by",user.id).order("created_at",{ascending:false}).limit(100);
  if(r.error)throw Error("draft_list_failed");
  return json({documents:r.data??[],limit:100});
 }catch(e){return failure(e)}
}
export async function POST(request:NextRequest){
 try{
  const {user,db}=await requireAccountingOwner(request.headers.get("authorization"));
  if(Number(request.headers.get("content-length")??0)>65536)return json({error:"invalid_draft"},400);
  let b:any;
  try{const raw=await request.text();if(raw.length>65536)throw Error();b=JSON.parse(raw)}catch{return json({error:"invalid_draft"},400)}
  if(!b||typeof b!=="object"||!uuid.test(b.key??"")||typeof b.date!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.date)||typeof b.description!=="string"||!b.description.trim()||b.description.length>500||b.currency!=="CAD"||!Array.isArray(b.lines)||b.lines.length<2||b.lines.length>100)return json({error:"invalid_draft"},400);
  if(b.lines.some((l:any)=>!l||typeof l.code!=="string"||!/^\d{4,12}$/.test(l.code)||!Number.isSafeInteger(l.debit)||!Number.isSafeInteger(l.credit)||l.debit<0||l.credit<0||l.debit>1000000000000||l.credit>1000000000000||(l.debit>0)===(l.credit>0)))return json({error:"invalid_line"},400);
  const lines=b.lines.map((l:any)=>({code:l.code,debit:l.debit,credit:l.credit}));
  const r=await db.rpc("accounting_save_journal_draft",{p_actor:user.id,p_key:b.key,p_date:b.date,p_description:b.description,p_lines:lines});
  if(r.error){
   const allowed=["invalid_draft","invalid_line_count","invalid_line","unbalanced_draft","period_locked","idempotency_conflict"];
   if(allowed.includes(r.error.message))return json({error:r.error.message},r.error.message==="idempotency_conflict"?409:400);
   throw Error("draft_save_failed");
  }
  if(typeof r.data!=="string"||!uuid.test(r.data))throw Error("draft_save_failed");
  return json({id:r.data,status:"draft",posted:false},201);
 }catch(e){return failure(e)}
}
