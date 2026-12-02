import { NextRequest, NextResponse } from 'next/server';
import { requireCommandCenterOwner, commandCenterError } from '@/lib/command-center/server';
import { accessRepositories } from '@/lib/command-center/access';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };
export async function POST(request: NextRequest) {
  try {
    const ctx = await requireCommandCenterOwner(request.headers.get('authorization'));
    const b = await request.json();
    const roles = ['none', 'pull', 'triage', 'push', 'maintain', 'admin'];
    if (!accessRepositories.includes(b.repository) || typeof b.username !== 'string'
      || !/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(b.username)
      || !roles.includes(b.role) || typeof b.email !== 'string' || b.confirmed !== true)
      return NextResponse.json({ error: 'invalid_native_request' }, { status: 400, headers });
    if (b.username.toLowerCase() === b.repository.split('/')[0].toLowerCase())
      return NextResponse.json({ error: 'repository_owner_cannot_be_changed' }, { status: 400, headers });
    const { data: employees, error: employeeError } = await ctx.supabase.rpc('command_center_list_employee_grants');
    if (employeeError || !Array.isArray(employees) || !employees.some(e => e.email?.toLowerCase() === b.email.toLowerCase()))
      return NextResponse.json({ error: 'employee_not_found' }, { status: 400, headers });
    const token = (b.repository.split('/')[0].toLowerCase() === 'linko-teq' ? process.env.LINKOTEQ_ORG_GITHUB_TOKEN?.trim() : undefined) || process.env.COMMAND_CENTER_GITHUB_ADMIN_TOKEN?.trim() || process.env.GPT7_GITHUB_TOKEN?.trim();
    if (!token) return NextResponse.json({ error: 'native_github_admin_not_configured' }, { status: 503, headers });
    const ghHeaders = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    const base = `https://api.github.com/repos/${b.repository}`;
    const meta = await fetch(base, { headers: ghHeaders, cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!meta.ok) return NextResponse.json({ error: 'native_github_repository_access_denied' }, { status: 503, headers });
    const repo = await meta.json();
    if (repo.permissions?.admin !== true) return NextResponse.json({ error: 'native_github_repository_admin_required' }, { status: 403, headers });
    // Personal account repositories do not advertise organization role support.
    if (repo.owner?.type !== 'Organization' && !['none', 'push'].includes(b.role))
      return NextResponse.json({ error: 'organization_required_for_granular_roles' }, { status: 400, headers });
    const response = await fetch(`${base}/collaborators/${encodeURIComponent(b.username)}`, {
      method: b.role === 'none' ? 'DELETE' : 'PUT', headers: { ...ghHeaders, 'Content-Type': 'application/json' },
      ...(b.role === 'none' ? {} : { body: JSON.stringify({ permission: b.role }) }),
      signal: AbortSignal.timeout(12000), cache: 'no-store',
    });
    if (!response.ok) return NextResponse.json({ error: 'native_github_change_rejected', githubStatus: response.status }, { status: 503, headers });
    const pending = response.status === 201;
    console.info('command-center-native-access', JSON.stringify({ actorId: ctx.user.id, targetUserId: employees.find(e => e.email?.toLowerCase() === b.email.toLowerCase())?.userId,
      githubUsername: b.username, repository: b.repository, role: b.role, state: pending ? 'invitation_pending' : b.role === 'none' ? 'removed' : 'applied' }));
    return NextResponse.json({ state: pending ? 'invitation_pending' : b.role === 'none' ? 'removed' : 'applied' }, { headers });
  } catch (error) { const e = commandCenterError(error); return NextResponse.json({ error: e.error }, { status: e.status, headers }); }
}
