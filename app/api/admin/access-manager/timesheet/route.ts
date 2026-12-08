import { NextRequest, NextResponse } from "next/server";
import { requireCommandCenterOwner, commandCenterError } from "@/lib/command-center/server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
// Verified shared Linkoteq Timesheet project. Fail closed if a deployment
// points to another Supabase project (which may also have a profiles table).
const timesheetOrigin = "https://xssiwlwlsyxrwdbninqe.supabase.co";

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireCommandCenterOwner(request.headers.get("authorization"));
    if (process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== timesheetOrigin) {
      return NextResponse.json({ error: "timesheet_project_not_verified" }, { status: 503, headers });
    }
    // Use the owner's authenticated, RLS-scoped client. No service role and
    // no changes to Timesheet roles, entries, or permissions.
    const role = await supabase.rpc("current_user_role");
    if (role.error) throw Error("timesheet_role_unavailable");
    if (role.data !== "manager" && role.data !== "admin") {
      return NextResponse.json({ error: "timesheet_manager_access_required" }, { status: 403, headers });
    }
    const [profiles, entries] = await Promise.all([
      supabase.from("profiles").select("id,full_name,email,role", { count: "exact" }).order("full_name").order("id").limit(1000),
      supabase.from("time_entries").select("id", { count: "exact", head: true }),
    ]);
    if (profiles.error || entries.error || profiles.count == null || entries.count == null ||
        profiles.data == null || profiles.data.length !== profiles.count) {
      throw Error("timesheet_read_unavailable");
    }
    return NextResponse.json({ profiles: profiles.data, summary: {
      profileCount: profiles.count, visibleEntryCount: entries.count,
    } }, { headers });
  } catch (error) {
    const result = commandCenterError(error);
    return NextResponse.json({ error: result.error }, { status: result.status, headers });
  }
}
