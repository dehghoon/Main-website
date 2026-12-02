// Read the permission stores used by the existing authorization checks.
export function employeePermissionSelection(
  userId: string,
  requests: { user_id: string; permissions: string[] }[],
  labelingEmployees: { user_id: string; permissions: string[] }[],
) {
  const platform = requests.find(r => r.user_id === userId)?.permissions ?? [];
  const labeling = labelingEmployees.find(e => e.user_id === userId)?.permissions ?? [];
  return [...new Set([...platform.filter(p => !p.startsWith('labeling.')), ...labeling])];
}
export function employeePermissionEndpoint(permission: string) {
  return permission.startsWith('labeling.') ? '/api/admin/access-manager/labeling' : '/api/admin/access-manager/permissions';
}
