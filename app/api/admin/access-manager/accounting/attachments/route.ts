import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {accountingHeaders as headers,requireAccountingOwner} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
import {MAX_ATTACHMENT_BYTES,identifyAttachment,attachmentFilename} from "@/lib/command-center/accounting/attachment";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const bucket="linkoteq-accounting-receipts";
const digest=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
export async function POST(request:NextRequest){
 try{
  const {user,db}=await requireAccountingOwner(request.headers.get("authorization"));
  if(Number(request.headers.get("content-length")??0)>MAX_ATTACHMENT_BYTES+65536)return json({error:"attachment_too_large"},413);
  let form:FormData;
  try{form=await request.formData()}catch{return json({error:"invalid_form"},400)}
  const documentId=form.get("documentId"),file=form.get("file");
  if(typeof documentId!=="string"||!uuid.test(documentId)||!(file instanceof File)||form.getAll("file").length!==1)return json({error:"invalid_attachment"},400);
  if(file.size<1||file.size>MAX_ATTACHMENT_BYTES)return json({error:"attachment_too_large"},413);
  const {data:doc,error:docError}=await db.from("accounting_documents").select("id,status,created_by").eq("id",documentId).eq("created_by",user.id).maybeSingle();
  if(docError)throw Error("attachment_document_lookup_failed");
  if(!doc||doc.status!=="draft")return json({error:"draft_not_found"},404);
  const bytes=new Uint8Array(await file.arrayBuffer()),mime=identifyAttachment(bytes);
  if(!mime||file.type!==mime)return json({error:"unsupported_attachment"},415);
  const hash=digest(bytes);
  const extension=mime==="application/pdf"?"pdf":mime==="image/jpeg"?"jpg":"png";
  const objectPath=documentId+"/"+hash+"."+extension;
  const lookup=()=>db.from("accounting_attachments").select("id,object_path,upload_state,review_status").eq("document_id",documentId).eq("sha256",hash).eq("uploaded_by",user.id).maybeSingle();
  let current=await lookup();
  if(current.error)throw Error("attachment_lookup_failed");
  if(!current.data){
   const reserved=await db.from("accounting_attachments").insert({document_id:documentId,object_path:objectPath,original_filename:attachmentFilename(file.name),mime_type:mime,byte_length:bytes.length,sha256:hash,uploaded_by:user.id}).select("id,object_path,upload_state,review_status").single();
   if(reserved.error){current=await lookup();if(current.error||!current.data)throw Error("attachment_reservation_failed")}
   else current={...current,data:reserved.data};
  }
  const record=current.data;
  if(!record||record.object_path!==objectPath||record.review_status!=="quarantined")throw Error("attachment_unavailable");
  if(record.upload_state!=="stored"){
   const stored=await db.storage.from(bucket).upload(objectPath,bytes,{contentType:mime,upsert:false,cacheControl:"0"});
   if(stored.error){
    // A retry after an uncertain upload must verify content before marking stored.
    const previous=await db.storage.from(bucket).download(objectPath);
    if(previous.error||!previous.data||previous.data.size!==bytes.length||digest(new Uint8Array(await previous.data.arrayBuffer()))!==hash)throw Error("attachment_upload_failed");
   }
   const confirmed=await db.rpc("accounting_confirm_attachment",{p_actor:user.id,p_attachment:record.id});
   if(confirmed.error||confirmed.data!==record.id)throw Error("attachment_confirmation_failed");
  }
  return json({id:record.id,uploadState:"stored",reviewStatus:"quarantined"},201);
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
