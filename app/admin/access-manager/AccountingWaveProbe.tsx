"use client";
import { useState, useEffect, useRef } from "react";

type Probe = { status: string; businessesReturned?: number; upstreamStatus?: number; writeVerified?: boolean };
const messages: Record<string, [string, string]> = {
  business_read_verified: ["Business list read successfully.", "خواندن فهرست شرکت‌ها موفق بود."],
  no_accessible_businesses: ["API responded, but no businesses were returned.", "API پاسخ داد، اما شرکتی برنگرداند."],
  not_configured: ["Wave token is not configured for this deployment.", "توکن Wave برای این نسخه تنظیم نشده است."],
  wave_http_error: ["Wave returned an HTTP error.", "Wave خطای HTTP برگرداند."],
  wave_graphql_error: ["Wave rejected the GraphQL query.", "Wave درخواست GraphQL را نپذیرفت."],
  unexpected_wave_response: ["Wave returned an unexpected response.", "پاسخ Wave غیرمنتظره بود."],
  wave_request_failed: ["The request to Wave failed.", "ارتباط با Wave ناموفق بود."],
  request_failed: ["The connection check is unavailable.", "تست اتصال در دسترس نیست."],
};
export default function AccountingWaveProbe({token, language}: {token: string; language: "en" | "fa"}) {
  const [result, setResult] = useState<Probe | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setResult(null); setBusy(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [token]);
  const fa = language === "fa";
  async function check() {
    if (!token || active.current) return;
    const controller = new AbortController();
    active.current = controller; setBusy(true); setResult(null);
    try {
      const response = await fetch("/api/admin/access-manager/accounting/wave-probe", {
        headers: {Authorization: "Bearer " + token}, cache: "no-store", signal: controller.signal,
      });
      const data = await response.json();
      if (active.current !== controller) return;
      if (response.status === 401 || response.status === 403) setResult({status: "request_failed"});
      else setResult({status: typeof data.status === "string" ? data.status : "request_failed",
        businessesReturned: data.businessesReturned, upstreamStatus: data.upstreamStatus});
    } catch {
      if (active.current === controller && !controller.signal.aborted) setResult({status: "request_failed"});
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }
  return <section lang={language} style={{maxWidth: "100%", overflowWrap:"anywhere"}}>
    <h2>{fa ? "حسابداری" : "Accounting"}</h2>
    <h3>{fa ? "اتصال Wave — آزمایش اولیه" : "Wave connection — initial check"}</h3>
    <p>{fa ? "این آزمایش فقط فهرست شرکت‌ها را می‌خواند و هیچ فاکتور یا تراکنشی ثبت نمی‌کند." : "This test reads the business list only. It creates no invoices or transactions."}</p>
    <button type="button" disabled={busy || !token} onClick={() => void check()} style={{minHeight:44,maxWidth:"100%"}}>{busy ? (fa ? "در حال بررسی…" : "Checking…") : (fa ? "تست اتصال Wave" : "Test Wave connection")}</button>
    {result && <div role="status" style={{marginTop:12}}>
      <strong>{(messages[result.status] ?? messages.request_failed)[fa ? 1 : 0]}</strong>
      {typeof result.businessesReturned === "number" && <p>{fa ? "تعداد شرکت‌های بازگشتی (حداکثر ۱۰): " : "Businesses returned (up to 10): "}{result.businessesReturned}</p>}
      {typeof result.upstreamStatus === "number" && <p>HTTP {result.upstreamStatus}</p>}
    </div>}
    <p>{fa ? "دسترسی نوشتن، حساب‌های مالی، فاکتورها و وضعیت پلن هنوز آزمایش نشده‌اند." : "Write access, financial accounts, invoices, and plan eligibility have not yet been tested."}</p>
  </section>;
}
