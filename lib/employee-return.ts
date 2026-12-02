// Only same-site paths may be used after employee authentication.
export function safeEmployeeReturn(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020]/.test(value)) return null;
  try { if (new URL(value, 'https://www.linkoteq.com').origin !== 'https://www.linkoteq.com') return null; } catch { return null; }
  if (/^\/(?:blog\/login|customer-login)(?:[/?#]|$)/.test(value)) return '/';
  return value;
}
export function resolveEmployeeReturn(explicit: string | null, referrer: string, origin: string): string {
  const requested = safeEmployeeReturn(explicit);
  if (requested) return requested;
  try { const previous = new URL(referrer); if (previous.origin === origin) return safeEmployeeReturn(previous.pathname + previous.search + previous.hash) ?? '/'; } catch {}
  return '/';
}
