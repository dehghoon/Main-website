import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compile = path => ts.transpileModule(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const policy = { exports: {} };
vm.runInNewContext(compile('../lib/command-center/github-maintenance-policy.ts'), { exports: policy.exports });
const { allowedActions, recommendation } = policy.exports;
const good = { protected: false, complete: true, ahead: 1, behind: 0, headSha: 'a'.repeat(40), baseSha: 'b'.repeat(40),
  mergedHead: false, openPulls: 1, sameRepository: true, draft: false, mergeable: true, mergeState: 'clean', checksPassed: true, checksCount: 2 };
test('old green CI cannot authorize a PR behind the current default branch', () => {
  assert.equal(allowedActions({ ...good, behind: 1 }).canMerge, false);
  assert.equal(recommendation({ ...good, behind: 100 }), 'behind-default-review-required');
  assert.equal(allowedActions(good).canMerge, true);
});
test('merge requires complete evidence, actual CI, clean current PR and default-branch target', () => {
  for (const patch of [{ complete: false }, { sameRepository: false }, { draft: true }, { mergeable: false }, { mergeable: undefined }, { mergeState: 'blocked' }, { checksPassed: false }, { checksCount: 0 }]) {
    assert.equal(allowedActions({ ...good, ...patch }).canMerge, false, JSON.stringify(patch));
  }
});
test('protected, active and unmerged branch deletion fails closed', () => {
  const merged = { ...good, ahead: 0, openPulls: 0 };
  assert.equal(allowedActions(merged).canDelete, true);
  for (const patch of [{ protected: true }, { complete: false }, { openPulls: 1 }, { ahead: 3, mergedHead: false }]) {
    assert.equal(allowedActions({ ...merged, ...patch }).canDelete, false);
  }
  assert.equal(allowedActions({ ...merged, ahead: 3, mergedHead: true }).canDelete, true, 'exact merged head permits squash-merged branch cleanup');
});
function harness({ behind = 0, protectedBranch = false, open = true, configured = true, fallback = false, repository = 'dehghoon/test-tool', orgCredential = false, mainSha = good.baseSha, headSha = good.headSha } = {}) {
  const calls = [];
  const repo = repository;
  const pr = { number: 1, state: 'open', head: { ref: 'feature', sha: headSha, repo: { full_name: repo } }, base: { ref: 'main' }, draft: false, mergeable: true, mergeable_state: 'clean' };
  const context = {
    exports: {}, process: { env: { ...(configured ? { COMMAND_CENTER_GITHUB_WRITE_TOKEN: 'test-only-placeholder' } : fallback ? { GPT7_GITHUB_TOKEN: 'test-only-fallback' } : {}), ...(orgCredential ? { LINKOTEQ_ORG_GITHUB_TOKEN: 'test-only-org' } : {}) } },
    AbortSignal, console: { info() {} }, URLSearchParams,
    require(name) {
      if (name.includes('repository-snapshot')) return { default: { tools: [{ repository: repo }], coreRepository: repo } };
      if (name.includes('development-tools')) return { additionalDevelopmentTools: [] };
      if (name.includes('github-maintenance-policy')) return policy.exports;
      throw Error(name);
    },
    async fetch(url, options) {
      const path = new URL(url).pathname.replace(`/repos/${repo}`, '');
      calls.push({ path, method: options.method, authorization: options.headers.Authorization });
      let data;
      if (options.method !== 'GET') data = { merged: true };
      else if (path === '') data = { default_branch: 'main' };
      else if (path === '/branches') data = [{ name: 'main', commit: { sha: mainSha }, protected: true }, { name: 'feature', commit: { sha: headSha }, protected: protectedBranch }];
      else if (path === '/pulls') data = new URL(url).searchParams.get('state') === 'open' && open ? [pr] : [];
      else if (path === '/pulls/1') data = pr;
      else if (path === '/branches/main') data = { commit: { sha: mainSha } };
      else if (path.startsWith('/compare/')) data = { ahead_by: 1, behind_by: behind, files: [] };
      else if (path.endsWith('/check-runs')) data = { check_runs: [{ status: 'completed', conclusion: 'success' }] };
      else if (path.endsWith('/status')) data = { state: 'success', statuses: [] };
      else if (path.startsWith('/commits/')) data = { commit: { committer: { date: '2026-01-01' } } };
      else throw Error(path);
      return { ok: true, status: 200, json: async () => data };
    },
  };
  vm.runInNewContext(compile('../lib/command-center/github-maintenance.ts'), context);
  return { service: context.exports, calls, repo };
}
const input = { action: 'merge-pr', pr: 1, headSha: good.headSha, baseSha: good.baseSha, confirmed: true };
test('mutation refreshes evidence and rejects changed head or base before a write', async () => {
  for (const patch of [{ mainSha: 'c'.repeat(40) }, { headSha: 'd'.repeat(40) }]) {
    const h = harness(patch);
    await assert.rejects(h.service.act(h.repo, input), /revision_changed/);
    assert.ok(h.calls.every(c => c.method === 'GET'));
  }
});
test('mutation cannot merge a stale PR or delete an active/protected/unmerged branch', async () => {
  const h = harness({ behind: 20 });
  await assert.rejects(h.service.act(h.repo, input), /merge_requires/);
  for (const patch of [{ protectedBranch: true }, { open: true }, { open: false }]) {
    const h = harness(patch);
    await assert.rejects(h.service.act(h.repo, { ...input, action: 'delete-branch', pr: undefined, branch: 'feature' }), /deletion_blocked/);
    assert.ok(h.calls.every(c => c.method === 'GET'));
  }
});
test('confirmation, write configuration and allowlist are mandatory', async () => {
  const h = harness();
  await assert.rejects(h.service.act(h.repo, { ...input, confirmed: false }), /confirmation_required/);
  await assert.rejects(h.service.inventory('attacker/arbitrary-repository'), /unknown_repository/);
  const unconfigured = harness({ configured: false });
  await assert.rejects(unconfigured.service.act(unconfigured.repo, input), /write_not_configured/);
  assert.equal(unconfigured.calls.length, 0);
});
test('clean current reviewed PR uses expected-head merge; closure does not delete branch', async () => {
  const h = harness();
  await h.service.act(h.repo, input);
  assert.deepEqual(h.calls.filter(c => c.method !== 'GET').map(c => [c.method, c.path]), [['PUT', '/pulls/1/merge']]);
  const close = harness();
  await assert.rejects(close.service.act(close.repo, { ...input, action: 'close-pr' }), /review_reason_required/);
  await close.service.act(close.repo, { ...input, action: 'close-pr', reason: 'Replaced by reviewed PR #2' });
  assert.deepEqual(close.calls.filter(c => c.method !== 'GET').map(c => [c.method, c.path]), [['PATCH', '/pulls/1']]);
});

test('existing server credential supports reviewed actions without a dedicated token', async () => {
  const h = harness({ configured: false, fallback: true });
  assert.equal(h.service.writesConfigured(), true);
  await h.service.act(h.repo, input);
  assert.deepEqual(h.calls.filter(c => c.method !== 'GET').map(c => [c.method, c.path]), [['PUT', '/pulls/1/merge']]);
});

test('organization token is selected only for organization repositories', async () => {
  const org = harness({repository:'Linko-teq/test-tool',orgCredential:true});
  await org.service.act(org.repo,input);
  assert.ok(org.calls.every(c=>c.authorization==='Bearer test-only-org'));
  const personal = harness({orgCredential:true});
  await personal.service.act(personal.repo,input);
  assert.ok(personal.calls.every(c=>c.authorization==='Bearer test-only-placeholder'));
  const orgOnly = harness({repository:'Linko-teq/test-tool',configured:false,orgCredential:true});
  await orgOnly.service.act(orgOnly.repo,input);
  assert.ok(orgOnly.calls.some(c=>c.method==='PUT'));
});
