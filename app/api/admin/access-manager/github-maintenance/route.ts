import { commandCenterAccess, assertScope, grantLevel, requiredGithubLevel } from '@/lib/command-center/access';
import { NextRequest, NextResponse } from 'next/server';
import { commandCenterError } from '@/lib/command-center/server';
import { act, inspect, inventory, maintenanceRepositories, MaintenanceError } from '@/lib/command-center/github-maintenance';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };
function failure(error: unknown) {
  const result = error instanceof MaintenanceError ? { status: error.status, error: error.message } : commandCenterError(error);
  return NextResponse.json({ error: result.error }, { status: result.status, headers });
}
export async function GET(request: NextRequest) {
  try {
    const access = await commandCenterAccess(request.headers.get('authorization'));
    const query = request.nextUrl.searchParams;
    const repository = query.get('repository');
    if (!repository) return NextResponse.json({ repositories: maintenanceRepositories.filter(repo => access.owner || grantLevel(access.grants, 'github', repo) > 0) }, { headers });
    if (!maintenanceRepositories.includes(repository)) throw new MaintenanceError(400, 'unknown_repository');
    const pr = query.get('pr');
    if (pr !== null && (!/^\d+$/.test(pr) || Number(pr) < 1 || !Number.isSafeInteger(Number(pr)))) throw new MaintenanceError(400, 'invalid_pr');
    const branch = query.get('branch');
    if (pr && branch) throw new MaintenanceError(400, 'choose_one_target');
    assertScope(access, 'github', repository, pr || branch ? 2 : 1);
    const data = pr || branch ? await inspect(repository, { pr: pr ? Number(pr) : undefined, branch: branch ?? undefined }) : await inventory(repository);
    return NextResponse.json({ ...data, accessLevel: access.owner ? 4 : grantLevel(access.grants, 'github', repository) }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest) {
  try {
    const access = await commandCenterAccess(request.headers.get('authorization'));
    // Bearer authentication is mandatory; cookie authentication is not accepted.
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) throw new MaintenanceError(403, 'forbidden');
    if (Number(request.headers.get('content-length') ?? 0) > 8192) throw new MaintenanceError(413, 'request_too_large');
    const body = await request.json();
    if (!maintenanceRepositories.includes(body.repository) || typeof body.action !== 'string'
      || typeof body.headSha !== 'string' || typeof body.baseSha !== 'string' || body.confirmed !== true
      || (body.pr !== undefined && (!Number.isSafeInteger(body.pr) || body.pr < 1))
      || (body.branch !== undefined && (typeof body.branch !== 'string' || body.branch.length > 255))
      || (body.reason !== undefined && typeof body.reason !== 'string')) throw new MaintenanceError(400, 'invalid_request');
    assertScope(access, 'github', body.repository, requiredGithubLevel(body.action));
    console.info('command-center-github-actor', JSON.stringify({ actorId: access.user.id, repository: body.repository, action: body.action }));
    return NextResponse.json(await act(body.repository, body), { headers });
  } catch (error) { return failure(error); }
}
