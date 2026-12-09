import { NextRequest, NextResponse } from "next/server";
import { requireCommandCenterOwner, commandCenterError } from "@/lib/command-center/server";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireCommandCenterOwner(request.headers.get("authorization"));
    if (process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== "https://xssiwlwlsyxrwdbninqe.supabase.co")
      return NextResponse.json({error:"accounting_project_not_verified"}, {status:503,headers});
    const result = await supabase.from("accounting_accounts")
      .select("id,code,name,account_class,account_group,normal_balance,is_active,is_postable", {count:"exact"})
      .order("code").limit(1000);
    if(result.error || !result.data || result.count === null || result.data.length !== result.count || !result.count)
      throw Error("accounting_chart_unavailable");
    return NextResponse.json({accounts:result.data, count:result.count, source:"database", waveMapped:false}, {headers});
  }catch(error){
    const result=commandCenterError(error);
    return NextResponse.json({error:result.error},{status:result.status,headers});
  }
}
