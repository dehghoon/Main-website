import { NextRequest, NextResponse } from 'next/server';
import snapshot from '@/lib/command-center/repository-snapshot.json';
import { commandCenterAccess, operationTools, grantLevel } from '@/lib/command-center/access';
import { commandCenterError } from '@/lib/command-center/server';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };
  try {
    const ctx = await commandCenterAccess(request.headers.get('authorization'));
    const tools = operationTools.filter(t => ctx.owner || grantLevel(ctx.grants, 'operations', t.tool) > 0);
    return NextResponse.json({ snapshot: { inspectedAt: snapshot.inspectedAt, latestAvailableVersion: snapshot.latestAvailableVersion, tools }, owner: ctx.owner,
      githubRepositories: accessList(ctx) }, { headers });
  } catch (error) { const e = commandCenterError(error); return NextResponse.json({ error: e.error }, { status: e.status, headers }); }
}
function accessList(ctx: {owner: boolean; grants: {scope: string;resource: string;level:number}[]}) {
  return ctx.grants.filter(g => g.scope === 'github' && g.level > 0).map(g => g.resource);
}
