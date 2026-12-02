'use client';
import { useEffect, useState } from 'react';
import { employeePermissionSelection, employeePermissionEndpoint } from '@/lib/command-center/employee-permissions';
export type Permission = { permission: string; area: string; label: string; description: string | null };
export type PermissionPreview = { catalog: Permission[]; permissions: string[] };
export default function ApprovedEmployeePermissions({ token, email, userId, preview }: {
  token: string; email: string; userId: string; preview?: PermissionPreview;
}) {
  const [state, setState] = useState<PermissionPreview | null>(preview ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function load(signal?: AbortSignal) {
    if (preview) return;
    const headers = { Authorization: `Bearer ${token}` };
    const responses = await Promise.all([
      fetch('/api/access-requests', { headers, signal, cache: 'no-store' }),
      fetch('/api/admin/access-manager/labeling', { headers, signal, cache: 'no-store' }),
    ]);
    if (responses.some(r => !r.ok)) throw new Error('خواندن مجوزهای فعلی ناموفق بود؛ وضعیت دسترسی تغییر نکرد.');
    const [platform, labeling] = await Promise.all(responses.map(r => r.json()));
    if (!(platform.requests ?? []).some((r: { user_id: string }) => r.user_id === userId)) {
      throw new Error('سابقهٔ مجوز این کارمند در دسترس نیست؛ برای جلوگیری از نمایش وضعیت نادرست، دوباره بارگذاری کنید.');
    }
    const permissions = employeePermissionSelection(userId, platform.requests ?? [], labeling.employees ?? []);
    if (!signal?.aborted) setState({ catalog: platform.catalog ?? [], permissions });
  }
  useEffect(() => {
    const controller = new AbortController();
    if (preview) { setState(preview); return () => controller.abort(); }
    setState(null); setError(''); setMessage('');
    void load(controller.signal).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [token, userId, preview]);
  async function change(permission: string, enabled: boolean) {
    setBusy(true); setError(''); setMessage('');
    try {
      if (preview) {
        setState(current => current ? { ...current, permissions: enabled ? [...new Set([...current.permissions, permission])] : current.permissions.filter(p => p !== permission) } : current);
        setMessage('فقط پیش‌نمایش تغییر کرد؛ هیچ مجوز واقعی ثبت نشد.');
        return;
      }
      const response = await fetch(employeePermissionEndpoint(permission), {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, permission, enabled }),
      });
      if (!response.ok) throw new Error('تغییر مجوز پذیرفته نشد.');
      setState(null); // Do not display stale permissions if read-back fails.
      await load();
      setMessage(enabled ? 'دسترسی اعطا و وضعیت دوباره خوانده شد.' : 'دسترسی لغو و وضعیت دوباره خوانده شد.');
    } catch (e) { setError(e instanceof Error ? e.message : 'تغییر ناموفق بود.'); }
    finally { setBusy(false); }
  }
  return <section aria-label="مجوز ابزارهای کارمند تأییدشده" style={{ marginBlock: 24 }}>
    <h4>دسترسی ابزارها و محیط‌های کاری</h4>
    <p>مجوزهای کارمند تأییدشده را همین‌جا اعطا یا لغو کنید. دسترسی اجرای ابزار، مشاهدهٔ Operations و نقش GitHub مستقل‌اند. مجوز ابزارهای مهندسی به‌صورت گروهی است؛ لیبلینگ مجوزهای جدا دارد.</p>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {!state ? <><p>{error ? 'مجوزها بارگذاری نشده‌اند.' : 'در حال خواندن مجوزهای فعلی…'}</p><button disabled={busy} type="button" onClick={() => { setError(''); void load().catch(e => setError(e.message)); }}>خواندن دوبارهٔ مجوزها</button></> :
      [...new Set(state.catalog.map(p => p.area))].map(area => <fieldset key={area} style={{ border: '1px solid #d9e5df', borderRadius: 10, padding: 14, marginBlock: 12 }}>
        <legend>{area}</legend>{state.catalog.filter(p => p.area === area).map(p => <label key={p.permission} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBlock: 12 }}>
          <input type="checkbox" disabled={busy} checked={state.permissions.includes(p.permission)} onChange={e => void change(p.permission, e.target.checked)} />
          <span>{p.label}{p.description && <span style={{ display: 'block', fontSize: 14, color: '#52665b' }}>{p.description}</span>}</span>
        </label>)}
      </fieldset>)}
  </section>;
}
