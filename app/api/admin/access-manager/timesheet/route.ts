import { NextRequest, NextResponse } from "next/server";
import { requireCommandCenterOwner, commandCenterError } from "@/lib/command-center/server";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const verifiedProject = "https://xssiwlwlsyxrwdbninqe.supabase.co";

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireCommandCenterOwner(request.headers.get("authorization"));
    if (process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== verifiedProject)
      return NextResponse.json({error:"timesheet_project_not_verified"}, {status:503,headers});
    const role = await supabase.rpc("current_user_role");
    if (role.error) throw Error("timesheet_role_unavailable");
    if (!["manager","admin"].includes(role.data))
      return NextResponse.json({error:"timesheet_manager_access_required"}, {status:403,headers});
    const [profiles, entries] = await Promise.all([
      supabase.from("profiles").select("id,full_name,email,role",{count:"exact"}).order("full_name").order("id").limit(1000),
      supabase.from("time_entries").select("id,user_id,work_date,duration_minutes",{count:"exact"}).order("work_date",{ascending:false}).order("id").limit(1000),
    ]);
    if (profiles.error || entries.error || profiles.count == null || entries.count == null ||
        profiles.data == null || entries.data == null || profiles.data.length !== profiles.count || entries.data.length !== entries.count)
      throw Error("timesheet_read_unavailable");
    const byPerson = new Map<string,{userId:string;fullName:string;minutes:number;entryCount:number}>();
    const profileNames = new Map<string,string>(profiles.data.map(p=>[p.id,p.full_name]));
    let loggedMinutes = 0;
    for (const entry of entries.data) {
      if (!profileNames.has(entry.user_id) || !Number.isSafeInteger(entry.duration_minutes) || entry.duration_minutes < 0)
        throw Error("timesheet_data_inconsistent");
      const person = byPerson.get(entry.user_id) ?? {userId:entry.user_id,fullName:profileNames.get(entry.user_id)!,minutes:0,entryCount:0};
      person.minutes += entry.duration_minutes; person.entryCount++; loggedMinutes += entry.duration_minutes;
      byPerson.set(entry.user_id,person);
    }
    return NextResponse.json({
      profiles:profiles.data,
      summary:{profileCount:profiles.count,visibleEntryCount:entries.count,loggedMinutes,peopleWithEntries:byPerson.size,approvalStatus:"not_available"},
      people:Array.from(byPerson.values()).sort((a,b)=>a.fullName.localeCompare(b.fullName)),
      entries:entries.data.map(e=>({id:e.id,userId:e.user_id,workDate:e.work_date,minutes:e.duration_minutes})),
    },{headers});
  } catch(error) {
    const result=commandCenterError(error);
    return NextResponse.json({error:result.error},{status:result.status,headers});
  }
}
