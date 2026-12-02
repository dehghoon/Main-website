'use client';
import { useEffect, useState } from 'react';
import type { Grant } from '@/lib/command-center/access';
type Employee = { email: string; userId: string; grants: Grant[] };
type Data = { employees: Employee[]; repositories: string[]; tools: string[]; nativeConfigured: boolean };
const labels = ['بدون دسترسی', 'مشاهده', 'ارزیابی', 'بستن PR / حذف برنچ مجاز', 'مرج PR واجد شرایط'];
export default function EmployeeScopedAccess({ token }: { token: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [username, setUsername] = useState('');
  const [repo, setRepo] = useState('');
  const [role, setRole] = useState('push');
  const [confirmed, setConfirmed] = useState(false);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  async function load() {
    const r = await fetch('/api/admin/access-manager/scoped-access', { headers, cache: 'no-store' });
    const b = await r.json(); if (!r.ok) throw new Error('خواندن دسترسی‌ها ناموفق بود.');
    setData(b); setEmail(current => current || b.employees[0]?.email || '');
    setRepo(current => current || b.repositories[0] || '');
  }
  useEffect(() => { void load().catch(e => setMessage(e.message)); }, [token]);
  const employee = data?.employees.find(e => e.email === email);
  async function change(scope: Grant['scope'], resource: string, level: number) {
    setBusy(true); setMessage('');
    try {
      const r = await fetch('/api/admin/access-manager/scoped-access', { method: 'POST', headers, body: JSON.stringify({ email, scope, resource, level }) });
      if (!r.ok) throw new Error('ذخیرهٔ مجوز رد شد.');
      await load(); setMessage('مجوز ذخیره شد و از درخواست بعدی اعمال می‌شود.');
    } catch (e) { setMessage(e instanceof Error ? e.message : 'ذخیره ناموفق'); }
    finally { setBusy(false); }
  }
  async function native() {
    setBusy(true); setMessage('');
    try {
      const r = await fetch('/api/admin/access-manager/native-github', { method: 'POST', headers, body: JSON.stringify({ email, username, repository: repo, role, confirmed }) });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error === 'organization_required_for_granular_roles' ? 'برای این نقش، مخزن باید متعلق به Organization باشد؛ سطح انتخاب‌شده اعمال نشد.' : b.error === 'native_github_admin_not_configured' ? 'اعتبارنامهٔ مدیریت کاربران GitHub تنظیم نشده است؛ هیچ دسترسی مستقیمی اعمال نشد.' : 'GitHub تغییر را نپذیرفت؛ مجوز مدیریت مخزن را بررسی کنید.');
      setMessage(b.state === 'invitation_pending' ? 'دعوت ارسال شد؛ دسترسی منتظر پذیرش کارمند در GitHub است.' : b.state === 'removed' ? 'دسترسی مستقیم حذف شد.' : 'دسترسی مستقیم در GitHub اعمال شد.');
      setConfirmed(false);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'تغییر ناموفق'); }
    finally { setBusy(false); }
  }
  return <section dir="rtl" lang="fa" style={{ marginBlock: 24 }}>
    <h3>دسترسی کارمند به مخزن‌ها و Operations</h3>
    <p>مجوزهای سایت و دسترسی مستقیم GitHub مستقل‌اند. هیچ مجوزی خودکار داده نمی‌شود.</p>
    <p><a href="/employee/operations">ورودی Operations کارکنان</a></p>
    {message && <p role="status">{message}</p>}
    <button type="button" disabled={busy} onClick={() => void load().catch(e => setMessage(e.message))}>خواندن دوباره</button>
    {data && <><label>کارمند <select value={email} disabled={busy} onChange={e => { setEmail(e.target.value); setUsername(''); setConfirmed(false); }}>
      <option value="">انتخاب کارمند</option>{data.employees.map(e => <option key={e.userId} value={e.email}>{e.email}</option>)}
    </select></label>
    {employee && <>
      <h4>GitHub داخل کامند سنتر · برای هر مخزن</h4>
      <p>سطح‌ها افزایشی‌اند. سطح مرج، شرط‌های CI و نبود تعارض را حذف نمی‌کند.</p>
      {data.repositories.map(repository => <label key={repository} style={{ display: 'block', marginBlock: 10 }}><bdi>{repository}</bdi> <select disabled={busy} value={employee.grants.find(g => g.scope === 'github' && g.resource === repository)?.level ?? 0} onChange={e => void change('github', repository, Number(e.target.value))}>
        {labels.map((label, level) => <option key={level} value={level}>{label}</option>)}
      </select></label>)}
      <h4>Operations · برای هر ابزار</h4>
      {data.tools.map(tool => <label key={tool} style={{ display: 'block', marginBlock: 10 }}><input type="checkbox" disabled={busy} checked={employee.grants.some(g => g.scope === 'operations' && g.resource === tool && g.level > 0)} onChange={e => void change('operations', tool, e.target.checked ? 1 : 0)} /> <bdi>{tool}</bdi></label>)}
      <h4>دسترسی مستقیم در GitHub</h4>
      <p>نام کاربری GitHub همین کارمند را پس از تطبیق هویت وارد کنید. این تغییر مستقل از مجوزهای سایت است. نقش‌های چندسطحی به Organization نیاز دارند؛ مخزن شخصی فقط همکاری خواندن/نوشتن را پشتیبانی می‌کند. برای مخزن عمومی، حذف همکاری مانع مشاهدهٔ عمومی نیست.</p>
      {!data.nativeConfigured && <p role="alert">اتصال مدیریت کاربران GitHub هنوز تنظیم نشده؛ تغییر مستقیم غیرفعال است. مجوزهای کامند سنتر مستقل کار می‌کنند.</p>}
      <label>GitHub username <input value={username} onChange={e => { setUsername(e.target.value); setConfirmed(false); }} /></label>
      <label>مخزن <select value={repo} onChange={e => { setRepo(e.target.value); setConfirmed(false); }}>{data.repositories.map(r => <option key={r}>{r}</option>)}</select></label>
      <label>نقش مستقیم <select value={role} onChange={e => { setRole(e.target.value); setConfirmed(false); }}>
        {[['none', 'حذف همکاری'], ['pull', 'Read · Organization'], ['triage', 'Triage · Organization'], ['push', 'Write / همکاری'], ['maintain', 'Maintain · Organization'], ['admin', 'Admin · Organization']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <p><a href={`https://github.com/${repo}/settings/access`}>بررسی دسترسی فعلی در تنظیمات GitHub</a></p>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />هویت GitHub این کارمند و تغییر دسترسی همین مخزن را تأیید می‌کنم.</label>
      <button type="button" disabled={busy || !confirmed || !username || !data.nativeConfigured} onClick={() => void native()}>اعمال در GitHub</button>
    </>}
    </>}
  </section>;
}
