import snapshot from './repository-snapshot.json';
import { additionalDevelopmentTools } from './development-tools';
import { requireAuthenticatedUser } from '../structural-labeling/server';

export const operationTools = [...snapshot.tools, ...additionalDevelopmentTools];
export const accessRepositories = ['Linko-teq/linkoteq-drawing-reconstruction', 'Linko-teq/linkoteq-structural-detection'];
export type Grant = { scope: 'github' | 'operations'; resource: string; level: number };
export function grantLevel(grants: Grant[], scope: Grant['scope'], resource: string) {
  if (scope === 'github') return 0; // Employees use their own GitHub account and native repository roles.
  return grants.find(g => g.scope === scope && g.resource === resource)?.level ?? 0;
}
export function requiredGithubLevel(action: string) {
  if (action === 'merge-pr') return 4;
  if (action === 'close-pr' || action === 'delete-branch') return 3;
  throw new Error('forbidden');
}
export async function commandCenterAccess(authorization: string | null) {
  const context = await requireAuthenticatedUser(authorization);
  if (!context.user.email_confirmed_at) throw new Error('forbidden');
  const owner = context.user.email?.toLowerCase() === 'dehghani.pmp@gmail.com';
  if (owner) return { ...context, owner: true, grants: [] as Grant[] };
  // RPC reads the current trusted employee role and grants, never signup metadata/JWT role.
  const { data, error } = await context.supabase.rpc('command_center_my_grants');
  if (error) throw new Error('access_storage_unavailable');
  return { ...context, owner: false, grants: ((data ?? []) as Grant[]).filter(g => g.scope === 'operations') };
}
export function assertScope(access: {owner: boolean; grants: Grant[]}, scope: Grant['scope'], resource: string, level = 1) {
  if (!access.owner && grantLevel(access.grants, scope, resource) < level) throw new Error('forbidden');
}
