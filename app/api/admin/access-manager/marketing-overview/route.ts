import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { commandCenterError, requireCommandCenterOwner } from "@/lib/command-center/server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };

export async function GET(request: NextRequest) {
  try {
    await requireCommandCenterOwner(request.headers.get("authorization"));
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw Error("overview_unavailable");
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = new Date(), week = new Date(now); week.setDate(week.getDate() - 7);
    const [seo, crm, blogs] = await Promise.all([
      db.from("seo_weekly_reports").select("generated_at,status,sources,recommendations").order("generated_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("crm_organizations").select("id,stage,owner_verified,consent_status,next_step,next_step_at,created_at", { count: "exact" }),
      db.from("blog_posts").select("id,title,status,created_at,published_at,cover_image_url").gte("created_at", week.toISOString()).order("created_at", { ascending: false }),
    ]);
    if (crm.error) throw Error("overview_crm_failed");
    const report = seo.data as any, ga4 = report?.sources?.ga4?.data?.current ?? {}, search = report?.sources?.searchConsole?.data?.current ?? {};
    const organizations = crm.data ?? [], drafts = (blogs.data ?? []).filter((post: any) => post.status === "draft"), missing = drafts.filter((post: any) => !post.cover_image_url);
    const attention: {id:string;title:string;detail:string;severity:"high"|"medium"|"low";target:string}[] = [];
    if (drafts.length) attention.push({ id: "drafts", title: `${drafts.length} draft${drafts.length === 1 ? "" : "s"} awaiting review`, detail: "Open the publishing workflow and confirm owner approval.", severity: "high", target: "blog" });
    if (missing.length) attention.push({ id: "covers", title: `${missing.length} draft${missing.length === 1 ? "" : "s"} missing cover images`, detail: "Add approved 1200 × 630 artwork before publication.", severity: "high", target: "blog" });
    if (report?.sources?.business?.error) attention.push({ id: "business", title: "Business Profile needs attention", detail: "The last data request failed. Open SEO for the exact connection status.", severity: "high", target: "seo" });
    attention.push({ id: "video", title: "Video automation is unverified", detail: "Muse / Flow must not be marked healthy until a real call succeeds.", severity: "medium", target: "video" });
    const calendar = (blogs.data ?? []).filter((post: any) => post.published_at && new Date(post.published_at) > now).map((post: any) => ({ date: post.published_at, title: post.title, kind: "Scheduled publication" })).slice(0, 7);
    return NextResponse.json({
      kpis: { sessions: ga4.sessions ?? null, clicks: search.clicks ?? null, impressions: search.impressions ?? null, trialStarts: null, newLeads: organizations.filter((row: any) => new Date(row.created_at) >= week).length || null, pipelineValue: null }, attention, calendar,
      integrations: [
        { name: "Google Cloud", status: report ? "green" : "amber", detail: report ? "Credentials reached at least one reporting workflow." : "No completed report evidence.", lastSuccess: report?.generated_at ?? null },
        { name: "GA4", status: report?.sources?.ga4?.status === "ready" ? "green" : "amber", detail: report?.sources?.ga4?.status === "ready" ? "Latest report succeeded." : "Latest successful call is unavailable.", lastSuccess: report?.generated_at ?? null },
        { name: "Search Console", status: report?.sources?.searchConsole?.status === "ready" ? "green" : "amber", detail: report?.sources?.searchConsole?.status === "ready" ? "Latest report succeeded." : "Latest successful call is unavailable.", lastSuccess: report?.generated_at ?? null },
        { name: "Business Profile", status: report?.sources?.business?.status === "ready" ? "green" : "red", detail: report?.sources?.business?.status === "ready" ? "Latest report succeeded." : "Latest call failed or is incomplete; see SEO.", lastSuccess: report?.sources?.business?.status === "ready" ? report.generated_at : null },
        { name: "Windsor.ai", status: "amber", detail: "Connection health is not tested by this endpoint.", lastSuccess: null },
        { name: "Muse / Flow", status: "amber", detail: "Automation has not been verified with a live call.", lastSuccess: null },
      ],
    }, { headers });
  } catch (error) { const result = commandCenterError(error); return NextResponse.json({ error: result.error }, { status: result.status, headers }); }
}
