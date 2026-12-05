import { NextRequest, NextResponse } from "next/server";
import { isDeepStrictEqual } from "node:util";
import { requireAuthenticatedUser } from "../../../../../lib/structural-labeling/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Status = "pass" | "warning" | "fail" | "unknown";
type Check = { name: string; status: Status; detail: string };
type Receipt = { id: string; original_filename: string | null; page_index: number | null; source_sha256: string; gpt7_repository: string | null; gpt7_commit_sha: string | null; gpt7_export_path: string | null; gpt7_exported_at: string | null };
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const targetRepo = "Linko-teq/linkoteq-structural-detection";
function validPath(v: unknown): v is string {
  return typeof v === "string" && v.length < 1024 && v.split("/").every(s => s !== "" && s !== "." && s !== ".." && !/[\\?#]/.test(s));
}
function pathUrl(path: string) { return path.split("/").map(encodeURIComponent).join("/"); }
function parentPath(path: string) { return path.split("/").slice(0,-1).join("/"); }

export async function GET(request: NextRequest) {
  const checks: Check[] = [];
  const drawings: Array<{ name: string; status: Status; detail: string }> = [];
  const checkedAt = new Date().toISOString();
  const environment = process.env.VERCEL_ENV || "local";
  let auth;
  try { auth = await requireAuthenticatedUser(request.headers.get("authorization")); }
  catch { return response({ error: "Authentication required." }, 401); }
  const { supabase, user } = auth;
  const role = user.app_metadata?.role ?? user.app_metadata?.user_type;
  if (role !== "owner" || user.email?.toLowerCase() !== "dehghani.pmp@gmail.com" || !user.email_confirmed_at) return response({ error: "Owner access required." }, 403);
  const permission = await supabase.from("structural_labeling_permissions").select("permission").eq("user_id", user.id).eq("permission","labeling.owner_review").maybeSingle();
  if (permission.error || !permission.data) return response({ error: "Owner review permission required." }, 403);
  const add = (name: string, status: Status, detail: string) => checks.push({ name, status, detail });
  const owner = process.env.GPT7_GITHUB_OWNER?.trim() || "Linko-teq";
  const repo = process.env.GPT7_GITHUB_REPO?.trim() || "linkoteq-structural-detection";
  const branch = process.env.GPT7_GITHUB_BRANCH?.trim() || "main";
  const configuredRepo = owner + "/" + repo;
  const token = (owner.toLowerCase() === "linko-teq" ? process.env.LINKOTEQ_ORG_GITHUB_TOKEN?.trim() : undefined) || process.env.GPT7_GITHUB_TOKEN?.trim();
  const destinationOk = configuredRepo.toLowerCase() === targetRepo.toLowerCase();
  add("Environment", token && destinationOk ? "pass" : "warning", token ? (destinationOk ? environment + " — export credentials present; validity checked separately." : "Configured repository is not the current GPT-7 organization repository.") : environment + " — GitHub export credentials are unavailable. No production credentials are copied into Preview.");
  const q = await supabase.from("structural_labeling_candidates").select("id,original_filename,page_index,source_sha256,gpt7_repository,gpt7_commit_sha,gpt7_export_path,gpt7_exported_at",{count:"exact"}).eq("workflow_state","owner-approved").is("deleted_at",null).order("created_at",{ascending:false}).limit(20);
  const rows: Receipt[] = q.data ?? [];
  add("Supabase connection", q.error ? "fail" : "pass", q.error ? "Approved drawing query failed." : (q.count ?? rows.length) + " approved pages visible to owner; up to 20 latest checked per run.");
  const missing = rows.filter(c => !c.gpt7_exported_at || !c.gpt7_commit_sha || !c.gpt7_export_path).length;
  add("Handoff receipts", q.error ? "unknown" : missing ? "warning" : "pass", q.error ? "Not checked." : missing + " of " + rows.length + " inspected approved pages lack a complete recorded export receipt.");
  // Fixed GitHub API origin. GET only, bounded time and no credential/error payload in the response.
  const gh = async (path: string) => {
    const r = await fetch("https://api.github.com/" + path, { method:"GET", headers:{ Authorization:"Bearer " + token, Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28" }, cache:"no-store", redirect:"error", signal:AbortSignal.timeout(7000) });
    return { status:r.status, data:r.ok ? await r.json() : null };
  };
  const readJson = async (repoName: string, file: string, ref: string) => {
    const r = await gh("repos/" + repoName + "/contents/" + pathUrl(file) + "?ref=" + encodeURIComponent(ref));
    if (r.status !== 200 || r.data?.encoding !== "base64" || typeof r.data?.content !== "string") return null;
    return JSON.parse(Buffer.from(r.data.content,"base64").toString("utf8"));
  };
  if (!token || !destinationOk) {
    for (const name of ["GitHub authentication","Repository access","Handoff contract","Approved revision consistency"]) add(name,"unknown","Not checked: configure the correct server-side GitHub connection.");
  } else {
    try {
      const identity = await gh("user");
      add("GitHub authentication", identity.status === 200 ? "pass" : identity.status === 401 ? "fail" : "unknown", identity.status === 200 ? "GitHub accepted the credential." : "GitHub identity request returned HTTP " + identity.status + ".");
      const repository = await gh("repos/" + targetRepo);
      const ref = await gh("repos/" + targetRepo + "/branches/" + encodeURIComponent(branch));
      const repoReadable = repository.status === 200 && repository.data?.private === true && ref.status === 200 && typeof ref.data?.commit?.sha === "string";
      add("Repository access", repoReadable ? "pass" : "fail", repoReadable ? "Current private GPT-7 repository and configured branch are readable. Write access is not tested." : "Repository is not verified private or branch is not readable (HTTP " + repository.status + "/" + ref.status + ").");
      if (repoReadable) {
        const snapshotRef: string = ref.data.commit.sha;
        const contract = await gh("repos/" + targetRepo + "/contents/contracts/manual-labeling-intake-v0.2.md?ref=" + encodeURIComponent(snapshotRef));
        const contractText = contract.data?.encoding === "base64" && typeof contract.data.content === "string" ? Buffer.from(contract.data.content,"base64").toString("utf8") : "";
        add("Handoff contract", contractText.includes("manual-labeling-intake-v0.2") && ["column","beam","wall"].every(c => contractText.includes(c)) ? "pass" : "unknown", "Checks availability of active v0.2 intake contract and class names; not a full contract validation.");
        if (!q.error) {
          // Limit concurrent remote requests and cap the sample; older pages are not silently marked verified.
          const sample = rows.slice(0,10);
          for (let i=0;i<sample.length;i+=5) {
            const results = await Promise.all(sample.slice(i,i+5).map(async c => {
              const name = (c.original_filename || c.id) + " · page " + ((c.page_index ?? 0)+1);
              const result = (status:Status,detail:string) => ({name,status,detail});
              if (!c.gpt7_exported_at || !c.gpt7_commit_sha || !c.gpt7_export_path) return result("warning","No complete export receipt; retry may be required.");
              if (!validPath(c.gpt7_export_path)) return result("warning","Invalid stored export path.");
              try {
                const manifest = await readJson(targetRepo,c.gpt7_export_path+"/manifest.json",snapshotRef);
                if (!manifest) return result("warning","Manifest not found at recorded path in current repository. Legacy receipt or relocated bundle; do not assume withdrawal.");
                if (manifest.candidate_id !== c.id || manifest.source_sha256 !== c.source_sha256 || manifest.page_index !== (c.page_index ?? 0)) return result("fail","Manifest identity, source hash or page does not match.");
                const files: unknown[] = [manifest.annotations_file,manifest.original_source_file,manifest.yolo_image_file];
                if (!files.every(validPath) || files.some(p => !p.startsWith((c.gpt7_export_path ?? "")+"/"))) return result("warning","Bundle paths need review.");
                const directories = await Promise.all([...new Set(files.map(parentPath))].map(p => gh("repos/"+targetRepo+"/contents/"+pathUrl(p)+"?ref="+encodeURIComponent(snapshotRef))));
                if (!files.every(p => directories.some(d => Array.isArray(d.data) && d.data.some((f:{type:string;path:string}) => f.type==="file" && f.path===p)))) return result("warning","One or more referenced bundle files are not verified.");
                const [annotation, latest] = await Promise.all([readJson(targetRepo,manifest.annotations_file,snapshotRef),supabase.from("structural_labeling_annotation_revisions").select("annotations,revision_no").eq("candidate_id",c.id).order("revision_no",{ascending:false}).limit(1).maybeSingle()]);
                if (latest.error || !latest.data || !Array.isArray(annotation?.annotations)) return result("unknown","Could not read annotation revision.");
                if (!isDeepStrictEqual(annotation.annotations,latest.data.annotations)) return result("warning","Stored and exported annotation arrays differ; review before training.");
                return result("pass","Current bundle identity, referenced files and saved annotation content match revision "+latest.data.revision_no+". Admission and training lineage not verified.");
              } catch { return result("unknown","Bundle check failed or timed out."); }
            }));
            drawings.push(...results);
          }
          add("Approved revision consistency", drawings.length && drawings.every(d=>d.status==="pass") ? "pass" : drawings.some(d=>d.status==="fail") ? "fail" : "warning", drawings.length+" latest approved pages inspected against the current branch (maximum 10); receipt history and exact revision lineage are not inferred.");
        }
      } else {
        add("Handoff contract","unknown","Repository unavailable.");
        add("Approved revision consistency","unknown","Repository unavailable.");
      }
    } catch { add("GitHub checks","unknown","GitHub connection failed or timed out; no write was attempted."); }
  }
  add("GPT-7 admission / YOLO training","unknown","Independent dataset admission, release membership and training lineage require GPT-7 evidence; handoff receipts do not prove them.");
  add("Withdrawal / recall","unknown","Awaiting authenticated GPT-7 withdrawal acknowledgement and versioned handoff support. Recall remains disabled.");
  add("GPT-7 → GPT-6","unknown","Runtime evidence delivery is not tested by this read-only repository check.");
  return response({environment,checkedAt,checks,drawings});
}
