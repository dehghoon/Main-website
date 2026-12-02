import snapshot from './repository-snapshot.json';
import { additionalDevelopmentTools } from './development-tools';
import { allowedActions, recommendation, type ReviewEvidence } from './github-maintenance-policy';

export const maintenanceRepositories = [...new Set([
  ...snapshot.tools.map(t => t.repository), ...additionalDevelopmentTools.map(t => t.repository),
  snapshot.coreRepository, 'Linko-teq/linkoteq-structural-detection', 'dehghoon/2D-Analysis',
])];
export class MaintenanceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const orgToken = (repository?: string) => repository?.split('/')[0].toLowerCase() === 'linko-teq' ? process.env.LINKOTEQ_ORG_GITHUB_TOKEN?.trim() : undefined;
const readToken = (repository?: string) => orgToken(repository) || process.env.COMMAND_CENTER_GITHUB_READ_TOKEN?.trim() || process.env.GPT7_GITHUB_TOKEN?.trim();
const writeToken = (repository?: string) => orgToken(repository) || process.env.COMMAND_CENTER_GITHUB_WRITE_TOKEN?.trim() || process.env.GPT7_GITHUB_TOKEN?.trim();
export function writesConfigured(repository?: string) { return Boolean(writeToken(repository)); }
// Reuse the existing server credential; a dedicated maintenance token takes priority.
// GitHub enforces its repository permissions on every request. Never expose it to the browser.
export async function gh(repository: string, path: string, method = 'GET', body?: unknown) {
  if (!maintenanceRepositories.includes(repository)) throw new MaintenanceError(400, 'unknown_repository');
  const token = method === 'GET' ? (readToken(repository) || writeToken(repository)) : writeToken(repository);
  if (method !== 'GET' && !token) throw new MaintenanceError(503, 'github_write_not_configured');
  const response = await fetch(`https://api.github.com/repos/${repository}${path}`, {
    method, cache: 'no-store', signal: AbortSignal.timeout(12000),
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch((error: Error) => {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new MaintenanceError(504, 'github_timeout');
    throw error;
  });
  if (!response.ok) {
    const rateLimited = response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0');
    const code = rateLimited ? 'github_rate_limited' : response.status === 401 ? 'github_token_invalid'
      : response.status === 403 ? 'github_permission_denied' : response.status === 404 ? 'github_not_found' : 'github_request_failed';
    console.warn('command-center-github-request-failed', JSON.stringify({ repository, method, status: response.status, code }));
    throw new MaintenanceError(response.status === 404 ? 404 : response.status === 422 || response.status === 409 ? 409 : 503, code);
  }
  return response.status === 204 ? null : response.json();
}
async function pages(repository: string, path: string, key?: string) {
  const items: any[] = [];
  for (let page = 1; page <= 10; page++) {
    const result = await gh(repository, `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    const rows = key ? result[key] : result;
    if (!Array.isArray(rows)) throw new MaintenanceError(503, 'invalid_github_response');
    items.push(...rows);
    if (rows.length < 100) return { items, complete: true };
  }
  return { items, complete: false };
}
const segment = (name: string) => encodeURIComponent(name);
export async function inventory(repository: string) {
  const [repo, branches, pulls, closed] = await Promise.all([
    gh(repository, ''), pages(repository, '/branches'), pages(repository, '/pulls?state=open'), pages(repository, '/pulls?state=closed'),
  ]);
  return { repository, defaultBranch: repo.default_branch as string, checkedAt: new Date().toISOString(),
    complete: branches.complete && pulls.complete, mergedCandidatesComplete: closed.complete, writesConfigured: writesConfigured(repository),
    branches: branches.items.map(b => ({ name: b.name as string, sha: b.commit.sha as string,
      protected: b.protected !== false || b.name === repo.default_branch,
      mergedHead: closed.items.some(p => p.merged_at && p.head.sha === b.commit.sha && p.head.repo?.full_name === repository && p.base.ref === repo.default_branch),
      openPulls: pulls.items.filter(p => p.head.repo?.full_name === repository && p.head.ref === b.name).map(p => p.number as number) })),
    pullRequests: pulls.items.map(p => ({ number: p.number as number, title: p.title as string,
      url: p.html_url as string, draft: Boolean(p.draft), updatedAt: p.updated_at as string,
      head: p.head.ref as string, headSha: p.head.sha as string, base: p.base.ref as string,
      foreign: p.head.repo?.full_name !== repository,
    })),
  };
}
async function ci(repository: string, sha: string) {
  const [checks, status] = await Promise.all([pages(repository, `/commits/${sha}/check-runs`, 'check_runs'), gh(repository, `/commits/${sha}/status`)]);
  const count = checks.items.length + (status.statuses?.length ?? 0);
  const hasSuccess = checks.items.some(c => c.status === 'completed' && c.conclusion === 'success')
    || (status.statuses ?? []).some((s: any) => s.state === 'success');
  return { count, passed: checks.complete && count > 0 && hasSuccess
    && checks.items.every(c => c.status === 'completed' && (c.conclusion === 'success' || c.conclusion === 'neutral' || c.conclusion === 'skipped'))
    && (!status.statuses?.length || status.state === 'success') };
}
export async function inspect(repository: string, target: { branch?: string; pr?: number }) {
  const inv = await inventory(repository);
  const pr = target.pr ? await gh(repository, `/pulls/${target.pr}`) : null;
  if (pr && pr.state !== 'open') throw new MaintenanceError(409, 'pull_request_not_open');
  const branch = pr ? pr.head.ref : target.branch;
  const own = !pr || pr.head.repo?.full_name === repository;
  const b = inv.branches.find(b => b.name === branch);
  if (!branch || (!b && own)) throw new MaintenanceError(404, 'branch_not_found');
  const headSha = pr ? pr.head.sha : b!.sha;
  const base = await gh(repository, `/branches/${segment(inv.defaultBranch)}`);
  const baseSha = base.commit.sha;
  const [comparison, commit, closed, check] = await Promise.all([
    gh(repository, `/compare/${baseSha}...${headSha}`), gh(repository, `/commits/${headSha}`),
    !pr && own ? pages(repository, `/pulls?state=closed&head=${encodeURIComponent(repository.split('/')[0] + ':' + branch)}`) : Promise.resolve({ items: [], complete: true }),
    pr ? ci(repository, headSha) : Promise.resolve({ count: 0, passed: false }),
  ]);
  const mainChanges = pr && comparison.behind_by > 0
    ? await gh(repository, `/compare/${headSha}...${baseSha}`) : null;
  const changedOnMain = new Set<string>((mainChanges?.files ?? []).map((f: any) => f.filename));
  const overlappingFiles = (comparison.files ?? []).filter((f: any) => changedOnMain.has(f.filename)).map((f: any) => f.filename as string) as string[];
  const mergedHead = closed.items.some(p => p.merged_at && p.head.sha === headSha && p.head.repo?.full_name === repository && p.base.ref === inv.defaultBranch);
  const evidence: ReviewEvidence = {
    complete: inv.complete && closed.complete,
    protected: !own || !b || b.protected || branch === inv.defaultBranch,
    headSha, baseSha, ahead: comparison.ahead_by, behind: comparison.behind_by, mergedHead,
    openPulls: own ? (b?.openPulls.length ?? 0) : 1,
    sameRepository: own && Boolean(pr) && pr.base.ref === inv.defaultBranch,
    draft: pr?.draft, mergeable: pr?.mergeable, mergeState: pr?.mergeable_state,
    checksPassed: check.passed, checksCount: check.count,
  };
  return { repository, branch, pr: pr?.number ?? null, defaultBranch: inv.defaultBranch, checkedAt: new Date().toISOString(),
    evidence, ...allowedActions(evidence), recommendation: recommendation(evidence),
    committedAt: commit.commit?.committer?.date ?? null,
    // Comparing file paths is useful evidence, never proof of semantic supersession.
    files: (comparison.files ?? []).map((f: any) => ({ path: f.filename as string, status: f.status as string })) as { path: string; status: string }[],
    overlappingFiles, mainChangesTruncated: (mainChanges?.files?.length ?? 0) >= 300,
    filesTruncated: (comparison.files?.length ?? 0) >= 300,
    compareUrl: `https://github.com/${repository}/compare/${baseSha}...${headSha}`,
  };
}
export async function act(repository: string, input: {
  action: string; branch?: string; pr?: number; headSha: string; baseSha: string; confirmed: boolean; reason?: string;
}) {
  if (!input.confirmed || !/^[a-f0-9]{40}$/.test(input.headSha) || !/^[a-f0-9]{40}$/.test(input.baseSha)) throw new MaintenanceError(400, 'confirmation_required');
  if (!writesConfigured(repository)) throw new MaintenanceError(503, 'github_write_not_configured');
  const current = await inspect(repository, { branch: input.branch, pr: input.pr });
  if (current.evidence.headSha !== input.headSha || current.evidence.baseSha !== input.baseSha) throw new MaintenanceError(409, 'revision_changed_refresh_required');
  if (input.action === 'delete-branch') {
    if (input.pr || !current.canDelete) throw new MaintenanceError(409, 'branch_deletion_blocked');
    await gh(repository, `/git/refs/heads/${segment(current.branch)}`, 'DELETE');
  } else if (input.action === 'close-pr') {
    if (!input.pr || !input.reason?.trim() || input.reason.length > 1000) throw new MaintenanceError(400, 'review_reason_required');
    await gh(repository, `/pulls/${input.pr}`, 'PATCH', { state: 'closed' });
  } else if (input.action === 'merge-pr') {
    if (!input.pr || !current.canMerge) throw new MaintenanceError(409, 'merge_requires_current_base_clean_ci_and_review');
    const result = await gh(repository, `/pulls/${input.pr}/merge`, 'PUT', { sha: input.headSha, merge_method: 'merge' });
    if (!result?.merged) throw new MaintenanceError(409, 'merge_not_completed');
  } else throw new MaintenanceError(400, 'unknown_action');
  // No secret or user email in the operational record. GitHub also records the actor.
  console.info('command-center-github-action', JSON.stringify({ repository, action: input.action, pr: input.pr,
    branch: current.branch, headSha: input.headSha, baseSha: input.baseSha, reason: input.reason?.trim().slice(0, 1000), at: new Date().toISOString() }));
  return { ok: true, action: input.action };
}
