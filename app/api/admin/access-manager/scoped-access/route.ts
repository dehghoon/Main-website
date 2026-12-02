import { NextRequest, NextResponse } from 'next/server';
import { requireCommandCenterOwner, commandCenterError } from '@/lib/command-center/server';
import { accessRepositories, operationTools, githubLevels } from '@/lib/command-center/access';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };
export async function GET(request: NextRequest) {
  try {
    const ctx = await requireCommandCenterOwner(request.headers.get('authorization'));
    const { data, error } = await ctx.supabase.rpc('command_center_list_employee_grants');
    if (error) throw new Error('access_storage_unavailable');
    return NextResponse.json({ employees: data, repositories: accessRepositories, tools: operationTools.map(t => t.tool), githubLevels,
      nativeConfigured: Boolean((process.env.LINKOTEQ_ORG_GITHUB_TOKEN?.trim() || process.env.COMMAND_CENTER_GITHUB_ADMIN_TOKEN?.trim() || process.env.GPT7_GITHUB_TOKEN?.trim())) }, { headers });
  } catch (error) { const e = commandCenterError(error); return NextResponse.json({ error: e.error }, { status: e.status, headers }); }
}
export async function POST(request: NextRequest) {
  try {
    const ctx = await requireCommandCenterOwner(request.headers.get('authorization'));
    const b = await request.json();
    if (typeof b.email !== 'string' || !Number.isInteger(b.level) || b.level < 0
      || (b.scope === 'github' ? !accessRepositories.includes(b.resource) || b.level > 4
        : b.scope !== 'operations' || !operationTools.some(t => t.tool === b.resource) || b.level > 1))
      return NextResponse.json({ error: 'invalid_grant' }, { status: 400, headers });
    const { error } = await ctx.supabase.rpc('command_center_manage_grant', { p_email: b.email, p_scope: b.scope, p_resource: b.resource, p_level: b.level });
    if (error) return NextResponse.json({ error: 'grant_rejected' }, { status: 400, headers });
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) { const e = commandCenterError(error); return NextResponse.json({ error: e.error }, { status: e.status, headers }); }
}
