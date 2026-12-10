import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 try{const {db,user}=await requireAccountingOwner(req.headers.get("authorization"));const r=await db.rpc("accounting_list_payables",{p_actor:user.id});if(r.error||!Array.isArray(r.data))throw Error("payables_unavailable");return NextResponse.json({rows:r.data},{headers})}
 catch(e){const r=commandCenterError(e);return NextResponse.json({error:r.error},{status:r.status,headers})}
}
