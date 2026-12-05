import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function source(path: string) {
  return readFileSync(`${process.cwd()}/${path}`, "utf8");
}

test("native studio is the entry point and old RegionKit bookmarks redirect", () => {
  const regionKitPage = source("app/structural-labeling/regionkit/page.tsx");
  const labelingPage = source("app/structural-labeling/page.tsx");
  const workspace = source("app/structural-labeling/StructuralLabelingWorkspace.tsx");
  assert.ok(regionKitPage.includes('redirect("/structural-labeling")'));
  assert.ok(labelingPage.includes("<StructuralLabelingWorkspace"));
  assert.ok(!labelingPage.includes("/structural-labeling/regionkit"));
  assert.ok(workspace.includes("built-in editor: column, beam, or wall"));
});

test("visual QA reuses the existing private-source overlay editor", () => {
  const shell = source("app/structural-labeling/AnnotationEditor.tsx");
  const editor = source("app/structural-labeling/EnhancedAnnotationEditor.tsx");
  const drawing = source("app/structural-labeling/PrivateSourceCanvas.tsx");
  const overlay = source("app/structural-labeling/RotatedAnnotationOverlay.tsx");
  const workspace = source("app/structural-labeling/StructuralLabelingWorkspace.tsx");

  assert.match(shell, /<EnhancedAnnotationEditor \{\.\.\.props\}/);
  assert.match(editor, /<PrivateSourceCanvas candidateId=\{candidate.id\}/);
  assert.match(drawing, /\/api\/structural-labeling\/source\/\$\{candidateId\}/);
  assert.match(drawing, /Authorization: `Bearer \$\{token\}`/);
  assert.match(editor, /validateRoundTrip/);
  assert.match(editor, /transform_validation_state\s*===\s*"validated"/);
  assert.match(overlay, /source_page_to_raster_affine/);
  assert.match(editor, /LABEL_CLASSES\.map/);
  assert.match(editor, /a\.map\(x=><RotatedAnnotationOverlay/);

  assert.match(workspace, /Submit saved labels for Owner QA/);
  assert.match(workspace, /Owner QA/);
  assert.match(workspace, /Revision Required/);
  assert.match(workspace, /reason\.trim\(\)/);
  assert.match(workspace, /busy \|\| savedLabelCount === 0/);
});

test("native studio preserves approval boundary and historical revisions are read-only", () => {
  const workspace = source("app/structural-labeling/StructuralLabelingWorkspace.tsx");
  const route = source("app/api/structural-labeling/candidates/route.ts");
  assert.ok(workspace.includes("Approval is not dataset admission or training readiness"));
  assert.ok(workspace.includes("canEdit={canEdit && !historical"));
  assert.ok(workspace.includes("includeApproved=1"));
  assert.ok(route.includes('searchParams.get("includeApproved")'));
  assert.ok(workspace.includes("Unsaved changes"));
});

test("native studio exposes the existing authenticated upload path for an empty queue", () => {
  const page = source("app/structural-labeling/StructuralLabelingWorkspace.tsx");
  const uploadPanel = source("app/structural-labeling/UploadDrawing.tsx");
  const uploadRoute = source("app/api/structural-labeling/upload/route.ts");

  assert.ok(page.includes("<UploadDrawing"));
  assert.match(uploadPanel, /\/api\/structural-labeling\/upload/);
  assert.ok(page.includes('has("labeling.upload")'));
  assert.ok(uploadPanel.includes("Upload selected"));
  assert.match(uploadRoute, /projectGroupId/);
  assert.match(uploadRoute, /requireAuthenticatedUser/);
  assert.match(uploadRoute, /"labeling_create_source_candidates"/);
  const uploadRpc = source("supabase/migrations/20261004000700_structural_labeling_milestone2_upload_batch.sql");
  assert.match(uploadRpc, /labeling_require\('labeling\.upload','employee'\)/);
});

test("owner work monitoring uses authenticated recorded activity without granting draft edit access", () => {
  const route = source("app/api/structural-labeling/candidates/route.ts");
  const workspace = source("app/structural-labeling/StructuralLabelingWorkspace.tsx");
  assert.ok(route.includes('baseRole === "owner" || baseRole === "admin"'));
  assert.ok(route.includes('permissionList.includes("labeling.owner_review")'));
  assert.ok(route.includes('permissionList.includes("labeling.workspace")'));
  assert.ok(route.includes('labeling_list_employee_permissions'));
  assert.ok(route.includes('.in("prior_state", ["suitable-for-labeling", "revision-required"])'));
  assert.ok(route.includes('.in("revision_kind", ["employee-draft", "employee-submission"])'));
  assert.ok(route.includes('private, no-store'));
  assert.ok(workspace.includes('Team work overview'));
  assert.ok(workspace.includes('Labeling by:'));
  assert.ok(workspace.includes('Last saved by:'));
  assert.ok(workspace.includes('baseRole === "employee" && has("labeling.annotate")'));
  assert.ok(workspace.includes('Owner monitoring only. Review actions become available after submission.'));
});

test("owner can distinguish upload, label and recorded GPT-7 handoff", () => {
 const route = source("app/api/structural-labeling/candidates/route.ts");
 const ui = source("app/structural-labeling/StructuralLabelingWorkspace.tsx");
 assert.ok(route.includes("uploadedBy: name(c.created_by)"));
 assert.ok(ui.includes("Uploaded by:"));
 assert.ok(ui.includes("Labeling by:"));
 assert.ok(ui.includes("gpt7-sent"));
 assert.ok(ui.includes("c.gpt7_exported_at && c.gpt7_commit_sha && c.gpt7_export_path"));
 assert.ok(!ui.includes("JSON.stringify({ revisions:"));
 assert.ok(ui.includes("Withdrawal must be acknowledged by GPT-7"));
});

test("GPT-7 diagnostics are owner-only and read-only, outside the daily editor", () => {
 const api = source("app/api/admin/access-manager/gpt7-diagnostics/route.ts");
 const panel = source("app/admin/access-manager/Gpt7IntegrationHealth.tsx");
 const ops = source("app/admin/access-manager/OperationsWorkspace.tsx");
 const editor = source("app/structural-labeling/AnnotationEditor.tsx");
 const page = source("app/structural-labeling/page.tsx");
 assert.ok(api.includes('role !== "owner"'));
 assert.ok(api.includes("labeling.owner_review"));
 assert.ok(api.includes('method:"GET"'));
 assert.ok(!api.includes("export async function POST"));
 assert.ok(api.includes("isDeepStrictEqual"));
 assert.ok(api.includes("Admission and training lineage not verified"));
 assert.ok(panel.includes("Run full diagnostics"));
 assert.ok(ops.includes('selected === "Structural Labeling" && !employee && !previewSnapshot'));
 assert.ok(!editor.includes("Check GPT-7 env"));
 assert.ok(!page.includes("Gpt7PreviewSync"));
 assert.ok(!ops.includes('href="/structural-labeling/regionkit"'));
});
