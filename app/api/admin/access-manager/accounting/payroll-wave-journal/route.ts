import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
import {LINKOTEQ_WAVE_BUSINESS_ID} from "@/lib/command-center/accounting/wave";
import {waveJournalCsv} from "@/lib/command-center/accounting/wave-journal-export";
export const dynamic="force-dynamic";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(req:NextRequest){
 try{
  const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));
  const p=req.nextUrl.searchParams,profile=p.get("profileId")??"",month=p.get("month")??"",kind=p.get("kind")??"";
  if(!uuid.test(profile)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!["issue","settlement"].includes(kind))return json({error:"invalid_request"},400);
  const w=await db.from("payroll_workers").select("id").eq("profile_id",profile).maybeSingle();if(w.error||!w.data)return json({error:"payroll_worker_not_found"},404);
  const op=await db.rpc("accounting_regular_pay_status",{p_actor:user.id,p_worker:w.data.id,p_period:month});if(op.error||!op.data?.issued)return json({error:"issued_payroll_required"},409);
  const id=kind==="issue"?op.data.journalId:op.data.settlementJournalId;if(!uuid.test(id??""))return json({error:"posted_journal_required"},409);
  const [d,l,a,m]=await Promise.all([
   db.from("accounting_documents").select("id,document_date,description,currency,status,document_type").eq("id",id).maybeSingle(),
   db.from("accounting_lines").select("account_id,debit_cents,credit_cents,line_number").eq("document_id",id).order("line_number").limit(100),
   db.from("accounting_accounts").select("id,code,name"),
   db.from("accounting_wave_mappings").select("account_id,wave_account_id").eq("wave_business_id",LINKOTEQ_WAVE_BUSINESS_ID)
  ]);
  if(d.error||l.error||a.error||m.error||!d.data||d.data.status!=="posted"||d.data.document_type!=="journal"||d.data.currency!=="CAD"||!l.data||l.data.length>=100)return json({error:"posted_journal_unavailable"},409);
  const lines=l.data.map(x=>{const account=a.data.find(y=>y.id===x.account_id);if(!account)throw Error("account_not_found");return {code:account.code,name:account.name,debitCents:Number(x.debit_cents),creditCents:Number(x.credit_cents),waveAccountId:m.data.find(y=>y.account_id===x.account_id)?.wave_account_id??null}});
  const result=waveJournalCsv({id:d.data.id,date:d.data.document_date,description:d.data.description??"Payroll journal",lines});
  return json({...result,journalId:id,financialWrites:0,waveTransferred:false,format:"manual_entry_worksheet_not_wave_import"});
 }catch(e){const r=commandCenterError(e);return json({error:r.error},r.status)}
}
