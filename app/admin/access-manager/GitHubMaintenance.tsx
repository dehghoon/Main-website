'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { inventory, inspect } from '@/lib/command-center/github-maintenance';
import styles from './operations.module.css';
type Inventory = Awaited<ReturnType<typeof inventory>> & { accessLevel?: number };
type Review = Awaited<ReturnType<typeof inspect>>;
const errorText = (error: unknown) => {
  const code = error instanceof Error ? error.message : '';
  const messages: Record<string, string> = {
    github_token_invalid: 'توکن گیت‌هاب نامعتبر یا منقضی شده است.',
    github_permission_denied: 'توکن سرور مجوز این درخواست را ندارد؛ دسترسی مخزن و PR / Contents / Checks باید بررسی شود.',
    github_rate_limited: 'محدودیت تعداد درخواست گیت‌هاب رسیده است؛ کمی بعد دوباره امتحان کنید.',
    github_not_found: 'مخزن یا برنچ پیدا نشد یا توکن به آن دسترسی ندارد.',
    github_timeout: 'پاسخ گیت‌هاب بیش از حد طول کشید؛ دوباره امتحان کنید.',
    revision_changed_refresh_required: 'نسخهٔ برنچ تغییر کرده؛ دوباره ارزیابی کنید.',
    github_write_not_configured: 'توکن نوشتن سرور تنظیم نشده است.',
    forbidden: 'نشست مالک مجوز این درخواست را ندارد؛ دوباره وارد حساب شوید.',
    unauthorized: 'نشست ورود منقضی شده؛ دوباره وارد حساب شوید.',
  };
  return messages[code] ?? 'درخواست انجام نشد؛ اتصال یا مجوز دسترسی را بررسی و دوباره امتحان کنید.';
};
const api = '/api/admin/access-manager/github-maintenance';
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('fa-IR', { timeZone: 'America/Toronto' }) : 'نامشخص';
const recommendations: Record<string, string> = {
  'merged-delete-candidate': 'کاندید حذف: تغییر تازهٔ ادغام‌نشده شناسایی نشد یا همین سرشاخه در PR مرج شده است.',
  'no-unique-commits-review-close': 'کامیت اختصاصی باقی نمانده؛ بررسی برای بستن PR پیشنهاد می‌شود.',
  'behind-default-review-required': 'از شاخهٔ اصلی عقب است؛ ممکن است منسوخ باشد. قبل از مرج، تغییرات باید روی نسخهٔ فعلی بازبینی و آزمایش شوند.',
  'conflict-review-required': 'تعارض دارد؛ مرج مستقیم پیشنهاد نمی‌شود.',
  'review-current-diff': 'تغییرات فعلی را بررسی کنید؛ عمر PR به‌تنهایی دلیل بستن یا مرج نیست.',
};
export default function GitHubMaintenance({ token, repository }: { token: string; repository?: string }) {
  const feedback = useRef<HTMLDivElement>(null);
  const [repos, setRepos] = useState<string[]>([]);
  const [records, setRecords] = useState<Record<string, Inventory>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (busy || review || message) {
      feedback.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      feedback.current?.focus({ preventScroll: true });
    }
  }, [busy, review, message]);
  const read = useCallback(async (query: URLSearchParams, signal?: AbortSignal) => {
    const response = await fetch(`${api}?${query}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'درخواست ناموفق');
    return data;
  }, [token]);
  useEffect(() => {
    const controller = new AbortController();
    setRecords({}); setErrors({}); setReview(null); setPendingAction(null); setConfirmed(false);
    async function load() {
      try {
        const registry = await read(new URLSearchParams(), controller.signal);
        const repositories: string[] = repository
          ? registry.repositories.filter((repo: string) => repo === repository)
          : registry.repositories;
        if (repository && repositories.length === 0) throw new Error('unknown_repository');
        if (controller.signal.aborted) return;
        setRepos(repositories);
        setSelected(current => current && repositories.includes(current) ? current : repositories[0]);
        // Bounded concurrency: all registered repositories, no burst of N scans.
        const queue = [...repositories] as string[];
        await Promise.all([0, 1].map(async () => {
          while (queue.length && !controller.signal.aborted) {
            const repo = queue.shift()!;
            try {
              const data = await read(new URLSearchParams({ repository: repo }), controller.signal);
              if (!controller.signal.aborted) setRecords(current => ({ ...current, [repo]: data }));
            } catch {
              if (!controller.signal.aborted) setErrors(current => ({ ...current, [repo]: 'دسترسی یا دریافت داده ناموفق؛ تعداد صفر فرض نمی‌شود.' }));
            }
          }
        }));
      } catch { if (!controller.signal.aborted) setMessage('خواندن فهرست مخزن‌ها ناموفق بود.'); }
    }
    void load();
    return () => controller.abort();
  }, [read, revision, repository]);
  const current = records[selected];
  async function examine(target: { pr?: number; branch?: string }) {
    setBusy(true); setReview(null); setMessage(''); setConfirmed(false); setReason(''); setPendingAction(null);
    try {
      const params = new URLSearchParams({ repository: selected });
      if (target.pr) params.set('pr', String(target.pr));
      if (target.branch) params.set('branch', target.branch);
      setReview(await read(params));
    } catch (error) { setMessage(errorText(error)); }
    finally { setBusy(false); }
  }
  async function execute() {
    if (!review || !confirmed || !pendingAction || !current?.writesConfigured) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(api, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ repository: review.repository, action: pendingAction,
          ...(review.pr ? { pr: review.pr } : { branch: review.branch }),
          headSha: review.evidence.headSha, baseSha: review.evidence.baseSha, confirmed: true, reason }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'failed');
      setMessage('اقدام با موفقیت در GitHub ثبت شد.'); setReview(null); setPendingAction(null);
      setRevision(v => v + 1);
    } catch (error) { setMessage(errorText(error)); setConfirmed(false); }
    finally { setBusy(false); }
  }
  return <section className={styles.panel} aria-label={repository ? `وضعیت و پاک‌سازی ${repository}` : "وضعیت و پاک‌سازی مخزن‌ها"}>
    <h2>وضعیت و پاک‌سازی GitHub · {repository ? <bdi>{repository.split('/')[1]}</bdi> : 'همهٔ مخزن‌های ثبت‌شده'}</h2>
    <p>PR باز، برنچ باقی‌مانده و تغییرات نسبت به شاخهٔ اصلی. هیچ موردی خودکار بسته، حذف یا مرج نمی‌شود. قدیمی بودن و CI سبزِ گذشته به معنی بی‌نیازی یا امن بودن مرج نیست.</p>
    <button type="button" disabled={busy} onClick={() => { setMessage(''); setRevision(v => v + 1); }}>{repository ? 'به‌روزرسانی وضعیت این ابزار' : 'خواندن دوبارهٔ همهٔ مخزن‌ها'}</button>
    {!repository && <div className={styles.toolPicker}>{repos.map(repo => <button type="button" key={repo} disabled={busy} aria-pressed={selected === repo} onClick={() => { setSelected(repo); setReview(null); setPendingAction(null); }}><bdi>{repo.split('/')[1]}</bdi> · {records[repo] ? `${records[repo].complete ? '' : 'حداقل '}${records[repo].pullRequests.length} PR / ${records[repo].branches.filter(b => b.name !== records[repo].defaultBranch).length} برنچ فرعی` : errors[repo] ? 'دریافت ناموفق' : 'در حال خواندن…'}</button>)}</div>}
    <div ref={feedback} tabIndex={-1} style={{ scrollMarginTop: 100 }} aria-live="polite">
    {message && <p role="alert">{message}</p>}
    {busy && <p role="status">در حال بررسی وضعیت فعلی GitHub…</p>}
    {review && <section className={styles.next} aria-label="بازبینی مورد انتخاب‌شده">
      <h3><bdi>{review.pr ? `PR #${review.pr}` : review.branch}</bdi></h3>
      <p>{recommendations[review.recommendation]}</p>
      <p>{review.evidence.ahead} کامیت اختصاصی · {review.evidence.behind} کامیت عقب از شاخهٔ اصلی · آخرین کامیت {date(review.committedAt)}</p>
      <p>سرشاخه <bdi>{review.evidence.headSha.slice(0, 7)}</bdi> · مبنای بررسی <bdi>{review.evidence.baseSha.slice(0, 7)}</bdi> · {review.evidence.checksCount ?? 0} بررسی CI · {review.evidence.checksPassed ? 'بررسی‌های همین سرشاخه موفق' : 'شواهد CI کافی نیست'}</p>
      <a href={review.compareUrl}>مشاهدهٔ تغییرات در برابر شاخهٔ اصلی فعلی</a>
      {review.overlappingFiles.length > 0 && <p role="alert">از زمان جداشدن این شاخه، همان فایل‌ها در شاخهٔ اصلی هم تغییر کرده‌اند: <bdi>{review.overlappingFiles.join('، ')}</bdi>. نیازمند بررسی تغییرات جدید و احتمال بازگرداندن رفتار قدیمی است.</p>}
      {review.mainChangesTruncated && <p>فهرست تغییرات جدید شاخهٔ اصلی ناقص است؛ هم‌پوشانی کامل مشخص نیست.</p>}
      <p>بررسی فایل‌ها به‌تنهایی اثبات نمی‌کند که تغییر قدیمی با تغییر جدید جایگزین شده است. پیش از مرج یا بستن، محتوای تغییر و نیاز فعلی را بررسی کنید.</p>
      <details><summary>فایل‌های تغییرکرده نسبت به نقطهٔ اشتراک</summary><ul>{review.files.map(f => <li key={f.path}><bdi>{f.path} · {f.status}</bdi></li>)}</ul>{review.filesTruncated && <p>فهرست فایل‌ها ممکن است ناقص باشد؛ مقایسهٔ کامل را در GitHub ببینید.</p>}</details>
      {review.pr && !review.canMerge && <p>مرج غیرفعال: PR باید برای شاخهٔ اصلی همین مخزن باشد، از نسخهٔ فعلی عقب نباشد، تعارض نداشته باشد و بررسی‌های سرشاخه موفق باشند.</p>}
      {!review.pr && review.evidence.ahead > 0 && review.evidence.openPulls === 0 && <p><a href={`https://github.com/${review.repository}/compare/${encodeURIComponent(review.defaultBranch)}...${encodeURIComponent(review.branch)}?expand=1`}>بررسی و ساخت PR در GitHub؛ مرج مستقیم برنچ انجام نمی‌شود</a></p>}
      {!review.pr && !review.canDelete && <p>حذف غیرفعال: برنچ محافظت‌شده، دارای PR باز، دارای تغییر ادغام‌نشده یا شواهد ناقص است.</p>}
      <div className={styles.toolPicker}>
        {review.pr ? <>
          <button type="button" disabled={busy || !current?.writesConfigured || (current.accessLevel ?? 4) < 3} onClick={() => { setPendingAction('close-pr'); setConfirmed(false); }}>بستن PR پس از بررسی</button>
          <button type="button" disabled={busy || !current?.writesConfigured || !review.canMerge || (current?.accessLevel ?? 4) < 4} onClick={() => { setPendingAction('merge-pr'); setConfirmed(false); }}>مرج PR به شاخهٔ اصلی</button>
        </> : <button type="button" disabled={busy || !current?.writesConfigured || !review.canDelete || (current?.accessLevel ?? 4) < 3} onClick={() => { setPendingAction('delete-branch'); setConfirmed(false); }}>حذف همین برنچ</button>}
      </div>
      {pendingAction && <div>
        <p>اقدام انتخاب‌شده: {pendingAction === 'close-pr' ? 'بستن PR؛ برنچ حذف نمی‌شود' : pendingAction === 'delete-branch' ? 'حذف برنچ؛ کامیت‌های تاریخچه بازنویسی نمی‌شوند' : 'مرج تغییرات بازبینی‌شده به شاخهٔ اصلی؛ ممکن است انتشار خودکار شروع شود'}</p>
        {pendingAction === 'close-pr' && <label>دلیل بستن (مثلاً جایگزین شدن با PR جدید)<textarea value={reason} maxLength={1000} onChange={e => setReason(e.target.value)} /></label>}
        <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />تغییرات نسخهٔ فعلی را بررسی کردم و این اقدام را برای همین مورد تأیید می‌کنم.</label>
        <button type="button" disabled={busy || !confirmed || (pendingAction === 'close-pr' && !reason.trim())} onClick={() => void execute()}>اجرای اقدام تأییدشده</button>
        <button type="button" disabled={busy} onClick={() => setPendingAction(null)}>انصراف</button>
        <p>قبل از اجرا، سرشاخه و شاخهٔ اصلی دوباره بررسی می‌شوند؛ تغییر نسخه نیازمند بررسی مجدد است. GitHub نیز محدودیت‌های مخزن را اعمال می‌کند.</p>
      </div>}
    </section>}
    </div>
    {errors[selected] && <p role="alert">{errors[selected]}</p>}
    {current && <>
      <h3><bdi>{selected}</bdi></h3>
      <p>شاخهٔ اصلی: <bdi>{current.defaultBranch}</bdi> · آخرین دریافت: {date(current.checkedAt)}</p>
      {!current.complete && <p role="alert">فهرست ناقص است؛ تعدادها حداقل هستند و اقدام نیازمند بررسی کامل است.</p>}
      {!current.writesConfigured && <p>دسترسی نوشتن سرور تنظیم نشده؛ بررسی‌ها فعال‌اند. بستن، حذف و مرج از داخل کامند سنتر تا تنظیم دسترسی نوشتن غیرفعال‌اند؛ لینک GitHub در دسترس است.</p>}
      {current.accessLevel === 1 && <p>سطح شما فقط مشاهده است؛ ارزیابی و اقدام نیاز به مجوز بالاتر مالک دارد.</p>}
      <h4>درخواست‌های ادغام باز · {current.pullRequests.length}</h4>
      {current.pullRequests.length === 0 && <p>PR بازی در این دریافت نیست.</p>}
      <ul>{current.pullRequests.map(pr => <li key={pr.number}>
        <a href={pr.url}><bdi>#{pr.number} · {pr.title}</bdi></a> · آخرین فعالیت {date(pr.updatedAt)} · {pr.draft ? 'پیش‌نویس' : 'باز'} · <bdi>{pr.head} → {pr.base}</bdi>
        {Date.now() - Date.parse(pr.updatedAt) > 30 * 86400000 && <strong> · بیش از ۳۰ روز بدون فعالیت؛ نیازمند بازبینی</strong>}
        <button type="button" disabled={busy || (current.accessLevel ?? 4) < 2} onClick={() => void examine({ pr: pr.number })}>بررسی نسبت به نسخهٔ فعلی</button>
      </li>)}</ul>
      <p>برنچ باقی‌مانده با سرشاخهٔ ثبت‌شده در PR مرج‌شده: {current.mergedCandidatesComplete ? '' : 'حداقل '}{current.branches.filter(b => b.name !== current.defaultBranch && b.mergedHead).length} · کاندید بررسی برای حذف، با کنترل مجدد محافظت و PR باز.</p>
      <h4>برنچ‌ها · {current.branches.length}</h4>
      <ul>{current.branches.map(branch => <li key={branch.name}>
        <a href={`https://github.com/${selected}/tree/${encodeURIComponent(branch.name)}`}><bdi>{branch.name}</bdi></a> · {branch.protected ? 'محافظت‌شده / حذف ممنوع' : branch.openPulls.length ? `${branch.openPulls.length} PR باز` : branch.mergedHead ? 'سرشاخه در PR مرج شده؛ کاندید ارزیابی حذف' : 'بدون PR باز؛ به معنی متروک بودن نیست'}
        <button type="button" disabled={busy || (current.accessLevel ?? 4) < 2} onClick={() => void examine({ branch: branch.name })}>ارزیابی برنچ</button>
      </li>)}</ul>
    </>}

  </section>;
}
