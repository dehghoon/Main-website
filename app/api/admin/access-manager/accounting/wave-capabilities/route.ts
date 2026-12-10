import {NextRequest,NextResponse} from "next/server";
import {requireAccountingOwner,accountingHeaders as headers} from "@/lib/command-center/accounting/server";
import {inspectWaveAccountingCapabilities} from "@/lib/command-center/accounting/wave-capabilities";
import {commandCenterError} from "@/lib/command-center/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
export async function GET(req:NextRequest){
 try{
  await requireAccountingOwner(req.headers.get("authorization"));
  try{return NextResponse.json(await inspectWaveAccountingCapabilities(),{headers})}
  catch(e){const code=e instanceof Error?e.message:"";return NextResponse.json({error:["wave_business_mismatch","wave_not_configured","wave_http_error","wave_response_unverified","wave_schema_unavailable"].includes(code)?code:"wave_schema_unavailable",financialWrites:0},{status:502,headers})}
 }catch(e){const r=commandCenterError(e);return NextResponse.json({error:r.error},{status:r.status,headers})}
}
