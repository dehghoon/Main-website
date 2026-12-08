import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = path => fs.readFileSync(path, "utf8");

test("marketing overview and CRM are additive, mobile-first owner views", () => {
  const operations = read("app/admin/access-manager/OperationsWorkspace.tsx");
  for (const tab of ["overview", "blog", "news", "seo", "competitors", "video", "crm"])
    assert.ok(operations.includes(`marketing === "${tab}"`), `${tab} tab missing`);
  assert.match(operations, /linkoteq-marketing-tab/);
  assert.match(read("app/admin/access-manager/operations.module.css"), /overflow-x: auto/);
  assert.match(read("app/admin/access-manager/CrmWorkspace.tsx"), /CASL guardrail/);
  assert.match(read("app/admin/access-manager/crm.module.css"), /@media\(max-width:440px\)/);
});

test("CRM APIs stay owner-only and private storage is RLS protected", () => {
  const route = read("app/api/admin/access-manager/crm/route.ts");
  assert.match(route, /requireCommandCenterOwner/);
  assert.match(route, /SUPABASE_SERVICE_ROLE_KEY/);
  const migration = read("supabase/migrations/20261208223000_marketing_crm_mvp.sql");
  for (const table of ["crm_organizations", "crm_contacts", "crm_consents", "crm_deals", "crm_activities", "crm_tasks", "crm_message_templates", "crm_audit_log"])
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
  assert.match(migration, /revoke all on public\.crm_organizations/);
  assert.doesNotMatch(migration, /public_email.*@/);
});
