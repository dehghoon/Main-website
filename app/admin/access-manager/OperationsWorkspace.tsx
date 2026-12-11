"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Boxes, GitPullRequest, Layers3, Megaphone, Network } from "lucide-react";
import GitHubProgress from "./GitHubProgress";
import Gpt7IntegrationHealth from "./Gpt7IntegrationHealth";
import GitHubMaintenance from "./GitHubMaintenance";
import { additionalDevelopmentTools } from "@/lib/command-center/development-tools";
import BlogReports from "./BlogReports";
import NewsReports from "./NewsReports";
import SeoWorkspace from "./SeoWorkspace";
import WorkbookTutorials from "./WorkbookTutorials";
import CompetitorWorkspace from "./CompetitorWorkspace";
import CrmWorkspace from "./CrmWorkspace";
import MarketingOverview from "./MarketingOverview";
import styles from "./operations.module.css";

type Tool = {
  tool: string;
  repository: string;
  commit: string | null;
  currentCore: string;
  targetCore: string;
  evidencePath: string | null;
};
export type Snapshot = { inspectedAt: string; latestAvailableVersion: string; tools: Tool[] };
type View = "coordination" | "tools" | "marketing" | "github";

const steps = [
  ["GPT-1", "مشخصات مهندسی", "آیین‌نامه، فرضیات و معیار پذیرش"],
  ["GPT-2", "موتور و تست", "پیاده‌سازی محاسبات و شواهد عددی"],
  ["GPT-3", "اپ و یکپارچه‌سازی", "رابط، API و پیش‌نمایش"],
  ["GPT-3 / GPT-4", "ساخت نسخهٔ آزمایشی و تست", "پیش‌نمایش، نمونهٔ مهندسی مرجع و ثبت نتیجه"],
  ["GPT-5", "بازبینی امنیت", "یافته‌ها، اصلاح و تست مجدد"],
  ["GPT-4", "آمادگی انتشار", "تطبیق Core و مرور شواهد و بازگشت نسخه"],
  ["Owner", "تأیید انتشار", "ثبت تصمیم مالک برای نسخهٔ مشخص"],
  ["GPT-3 / GPT-4", "استقرار و آزمون نهایی", "استقرار مصوب و آزمون نماینده در محیط اصلی"],
] as const;

const detectionHandoff = {
  id: "structural-detection-evidence-v0.2",
  contract: "https://github.com/Linko-teq/linkoteq-structural-detection/blob/main/contracts/structural-detection-evidence-v0.2.md",
  status: "قرارداد v0.2 فعال و مرز تحویل بررسی شده؛ آموزش، آداپتور اجرا و آزمون سرتاسری در انتظار",
  stage: ["GPT-7 → GPT-6", "نقطهٔ اتصال مشترک: تحویل شواهد تشخیص به PDF to Model", "قرارداد فعال؛ اتصال عملیاتی کامل نیست"] as const,
} as const;

// Dataset preparation is a prerequisite lifecycle, not a per-PDF runtime step.
const detectorPreparationStages = [
    [
      "کارمند / مالک / وب‌سایت",
      "ثبت دستی برچسب در RegionKit",
      "گردش‌کار دستی ثبت شده"
    ],
    [
      "کارمند / مالک / وب‌سایت",
      "بازبینی و تأیید مالک",
      "گردش‌کار دستی ثبت شده"
    ],
    [
      "کارمند / مالک / وب‌سایت",
      "بسته‌بندی و تحویل به صف GPT-7",
      "گردش‌کار دستی ثبت شده"
    ],
    [
      "GPT-7",
      "اعتبارسنجی بسته و تصمیم پذیرش",
      "پذیرش و آماده‌سازی داده"
    ],
    [
      "GPT-7",
      "کنترل کیفیت ستون، تیر و دیوار",
      "پذیرش و آماده‌سازی داده"
    ],
    [
      "GPT-7",
      "تقسیم بر اساس پروژه و کنترل نشت",
      "پذیرش و آماده‌سازی داده"
    ],
    [
      "GPT-7",
      "ساخت مجموعهٔ آزمون ثابت",
      "پذیرش و آماده‌سازی داده"
    ],
    [
      "GPT-7",
      "آماده‌سازی بستهٔ YOLO",
      "پذیرش و آماده‌سازی داده"
    ],
    [
      "GPT-7",
      "بنچمارک خط پایه",
      "اجرای این مرحله در انتظار"
    ],
    [
      "GPT-7",
      "آموزش کاندید YOLO پس از مجوز",
      "اجرای این مرحله در انتظار"
    ],
    [
      "GPT-7",
      "ارزیابی precision و recall هر کلاس",
      "اجرای این مرحله در انتظار"
    ],
    [
      "GPT-7",
      "تحلیل تشخیص‌های غلط و موارد ازدست‌رفته",
      "اجرای این مرحله در انتظار"
    ],
    [
      "GPT-7",
      "ثبت نسخه، شواهد و مسیر بازگشت",
      "اجرای این مرحله در انتظار"
    ],
    [
      "GPT-7",
      "تأیید کاندید برای اجرا",
      "اجرای این مرحله در انتظار"
    ],
    [
      "GPT-7",
      "ساخت و آزمون آداپتور inference",
      "اجرای این مرحله در انتظار"
    ],
] as const;

const drawingStages: Record<string, readonly (readonly [string, string, string])[]> = {
  "Structural Labeling": [
    [
      "کارمند",
      "برچسب‌گذاری دستی ستون، تیر و دیوار در RegionKit",
      "گردش‌کار ثبت شده"
    ],
    [
      "مالک",
      "بازبینی بصری، تأیید یا درخواست اصلاح",
      "گردش‌کار ثبت شده"
    ],
    [
      "وب‌سایت",
      "اعتبارسنجی بسته و ارسال به صف GPT-7 پس از تأیید مالک",
      "مسیر تحویل ثبت شده"
    ],
    [
      "GPT-7",
      "کنترل منشأ، مختصات، کیفیت و تصمیم مستقل دربارهٔ پذیرش داده",
      "پذیرش جدا از تأیید مالک است"
    ],
    ["GPT-7", "بنچمارک، آموزش و ارزیابی مدل از داده‌های پذیرفته‌شده", "آموزش نیازمند مجوز؛ اجرا در انتظار"],
    ["GPT-7", "ثبت نسخهٔ تأییدشده و ساخت آداپتور اجرای تشخیص", "اجرای این مرحله در انتظار"],
    detectionHandoff.stage
  ],
  "PDF to Model": [
    [
      "GPT-6",
      "نرمال‌سازی PDF و تصویر",
      "پیاده‌سازی ثبت شده"
    ],
    [
      "GPT-6",
      "ثبت تبدیل مختصات صفحه",
      "پیاده‌سازی ثبت شده"
    ],
    [
      "GPT-6",
      "استخراج گرید اولیه",
      "پیاده‌سازی ثبت شده"
    ],
    [
      "GPT-6",
      "بررسی اولیهٔ شواهد مقیاس",
      "تأیید مقیاس پیش از ثبت هندسهٔ فیزیکی الزامی است"
    ],
    [
      "GPT-6",
      "OCR و بازبینی نام گریدها",
      "قابل پیشبرد پیش از YOLO"
    ],
    ["GPT-6 → GPT-7", "ارسال درخواست تشخیص: تصویر ثابت صفحه، شناسهٔ منبع و صفحه، ابعاد پیکسلی، مختصات source-page، نسخهٔ قرارداد و کلاس‌ها و منشأ پیش‌پردازش", "مرحلهٔ اتصال موردنیاز؛ آداپتور اجرا و آزمون سرتاسری در انتظار"],
    ["GPT-7", "تشخیص ستون، تیر و دیوار با نسخهٔ تأییدشدهٔ مدل", "اجرای تشخیص در انتظار؛ آموزش برای هر PDF تکرار نمی‌شود"],
    detectionHandoff.stage,
    [
      "GPT-6",
      "اعتبارسنجی نسخه، شناسهٔ صفحه، منشأ و مختصات شواهد",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "تطبیق تشخیص با خطوط PDF و گرید اولیه",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "دقیق‌سازی محور و تقاطع گریدها",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "بازبینی نام گریدها و ابعاد مقیاس",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "تطبیق مرکز و محور ستون",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "بازسازی محور و دو انتهای تیر",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "کنترل اتصال تیر به ستون و دیوار",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "بازسازی محور، مرز و ضخامت دیوار",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "تعیین تراز و امتداد قائم از مدارک معتبر",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "کنترل گره‌های تکراری، اعضای جدا و توپولوژی",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "ارجاع تعارض‌ها به بازبینی انسانی",
      "تست یکپارچه با خروجی YOLO در انتظار"
    ],
    [
      "GPT-6",
      "ثبت آزمایشی Surface دیوار بازبینی‌شده",
      "شاهد CI با Core 0.5"
    ],
    [
      "GPT-6",
      "نگاشت گرید، گره، عضو و سطح به Core 0.6",
      "تأیید اجرایی در انتظار"
    ],
    [
      "GPT-6",
      "اعتبارسنجی StructuralModel و ثبت خروجی بازبینی‌شده",
      "تأیید اجرایی در انتظار"
    ],
    [
      "GPT-6 / GPT-3",
      "تحویل مدل معتبر به 3D Model",
      "یکپارچه‌سازی و آزمون در انتظار"
    ],
    [
      "GPT-6 / GPT-3",
      "آزمون سرتاسری از PDF مرجع تا مدل سه‌بعدی",
      "یکپارچه‌سازی و آزمون در انتظار"
    ],
    [
      "GPT-3 / GPT-4 / Owner",
      "پیش‌نمایش، تأیید انتشار و آزمون محیط اصلی",
      "در انتظار"
    ]
  ]
};

const toolEvidence: Record<string, { stage: number; observation: string; next: string; owner: string; statusPath?: string }> = {
  "Structural Labeling": { stage: 2, observation: "مسیر ثبت برچسب، بازبینی مالک و تحویل به GPT-7 در مخزن مستند است. پذیرش داده توسط GPT-7 مرحله‌ای جداگانه است.", next: "یک نمونهٔ مجاز را از بازبینی مالک تا رسیدن بستهٔ معتبر به صف GPT-7 بررسی کن.", owner: "GPT-3 / GPT-7", statusPath: "docs/STRUCTURAL_LABELING_GPT7_HANDOFF.md" },
  "PDF to Model": { stage: 2, observation: "مخزن بازسازی برای تبدیل نقشهٔ PDF یا تصویر به هندسهٔ قابل بازبینی ثبت شده است. سازگاری نسخهٔ اجرایی با Core 0.6 تأیید نشده است.", next: "مسیر PDF، OCR و مقیاس، بازسازی GPT-6، بازبینی انسانی و تحویل به 3D Model را با نمونهٔ مرجع بررسی کن.", owner: "GPT-6 / GPT-7 / GPT-3", statusPath: "project-status.json" },
  "3D Model": { stage: 2, observation: "مهاجرت ویرایشگر به Core 0.6 در مخزن ثبت شده است. گزارش پروژه، بررسی اجرایی پس از تغییر ویرایشگر را باز گذاشته است.", next: "تست واردکردن، ویرایش و خروجی گرفتن را روی نسخهٔ فعلی ثبت کن.", owner: "GPT-3 / GPT-4", statusPath: "project-status.json" },
  "SAP2000 Importer": { stage: 2, observation: "تحویل مشخصات GPT-1 به GPT-2 و فایل پیاده‌سازی تحویل به مدل در مخزن ثبت شده‌اند. هم‌ارزی تحلیلی نیاز به شاهد مستقل دارد.", next: "حفظ داده‌های منبع و نگاشت به 3D Model را روی فایل‌های مرجع بررسی کن.", owner: "GPT-2 / GPT-3", statusPath: "handoffs/gpt1-to-gpt2.md" },
  "Snow Load": { stage: 7, observation: "آزمون نمایندهٔ تولید برای Core 0.5 ثبت شده است. مرز 0.6 در کد دیده شده و به آزمون مجدد نیاز دارد.", next: "بار برف و فشار سطحی را در نسخهٔ 0.6 با مرجع مقایسه کن.", owner: "GPT-2 / GPT-4", statusPath: "project-status.json" },
  "Wind Load": { stage: 2, observation: "کاتالوگ اقلیمی در کد پین شده است. قرارداد بار خروجی برای Core هنوز در این مرور تأیید نشده است.", next: "سازگاری کاتالوگ و قرارداد خروجی بار را بررسی کن.", owner: "GPT-1 / GPT-2" },
  "Seismic": { stage: 2, observation: "تحویل استاتیکی نسخه‌دار در کد وجود دارد. نگاشت آن به قالب استاندارد Core تأیید نشده است.", next: "نگاشت و آزمون نمونهٔ تحویل استاتیکی به Core را ثبت کن.", owner: "GPT-2 / GPT-4" },
  "W-Section": { stage: 7, observation: "مخزن آزمون تولید را برای Core 0.5 گزارش می‌کند. سازگاری اجرای فعلی 0.6 جداگانه بررسی می‌شود.", next: "نتایج مقاطع مرجع و برابری خروجی Core 0.6 را دوباره بررسی کن.", owner: "GPT-2 / GPT-4", statusPath: "project-status.json" },
  "Wood Design": { stage: 1, observation: "کد ابزار مشاهده شده است. اتصال اجرایی استاندارد به Core در مرور مخزن پیدا نشد.", next: "مرز موتور و وابستگی‌های Core را مستند کن.", owner: "GPT-2 / GPT-4" },
  "Concrete Beam": { stage: -1, observation: "شاهدی از کد یا تست در مرور مخزن در دسترس نبود.", next: "دسترسی خواندن مخزن و شواهد مراحل را بررسی کن.", owner: "GPT-4" },
};

const core = "https://github.com/dehghoon/linkoteq-structural-core";
const canonical = `${core}/blob/c628d25982760936ff0e652047d0c1440d5a004b`;
const tabs = [
  { id: "coordination", label: "هماهنگی GPTها", icon: Network },
  { id: "tools", label: "توسعهٔ ابزارها", icon: Boxes },
  { id: "marketing", label: "بازاریابی", icon: Megaphone },
  { id: "github", label: "وضعیت و پاک‌سازی GitHub", icon: GitPullRequest },
] as const;

export default function OperationsWorkspace({ token, employee = false, previewSnapshot, language, onLanguageChange }: { token: string; employee?: boolean; previewSnapshot?: Snapshot; language?: "en" | "fa"; onLanguageChange?: (language: "en" | "fa") => void }) {
  const [view, setView] = useState<View>(employee ? "tools" : "coordination");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(previewSnapshot ?? null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(employee ? (previewSnapshot?.tools[0]?.tool ?? "") : "3D Model");
  const [marketing, setMarketingState] = useState<"overview" | "blog" | "news" | "video" | "seo" | "competitors" | "crm">("overview");

  const setMarketing = (tab: string) => {
    const allowed = ["overview", "blog", "news", "video", "seo", "competitors", "crm"] as const;
    if (!allowed.includes(tab as (typeof allowed)[number])) return;
    setMarketingState(tab as (typeof allowed)[number]);
    try { window.localStorage.setItem("linkoteq-marketing-tab", tab); window.history.replaceState(null, "", `#marketing-${tab}`); } catch { /* Navigation still works without persistence. */ }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash.replace("#marketing-", "");
    const saved = window.localStorage.getItem("linkoteq-marketing-tab") || "";
    const tab = hash || saved;
    if (["overview", "blog", "news", "video", "seo", "competitors", "crm"].includes(tab)) setMarketingState(tab as typeof marketing);
  }, []);

  useEffect(() => {
    if (previewSnapshot) return;
    const controller = new AbortController();
    fetch(employee ? "/api/admin/access-manager/operations" : "/api/admin/access-manager/core", {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
    }).then(async response => {
      if (!response.ok) throw new Error("Evidence unavailable");
      const data = await response.json();
      if (!controller.signal.aborted) {
        setSnapshot(data.snapshot);
        if (employee) setSelected(data.snapshot.tools[0]?.tool ?? "");
      }
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [token, employee, previewSnapshot]);

  const tools = [...(snapshot?.tools ?? []), ...(employee ? [] : additionalDevelopmentTools)];
  const tool = tools.find(item => item.tool === selected);
  const evidence = toolEvidence[selected];
  return <section className={styles.workspace} aria-label="محیط کاری لینکوتک">
    <header className={styles.hero}>
      <div className={styles.heroIcon}><Layers3 aria-hidden="true" /></div>
      <div className={styles.heroCopy}><span>LINKOTEQ COMMAND CENTER</span><h1>محیط کاری لینکوتک</h1>
        <p>هماهنگی عامل‌ها، توسعهٔ ابزارهای مهندسی و بازاریابی</p></div>
      {onLanguageChange && <div className={styles.languageSwitcher} role="group" aria-label="Page language">
        <button type="button" lang="en" dir="ltr" aria-label={language === "fa" ? "تغییر به انگلیسی" : "Switch to English"} aria-pressed={language === "en"} onClick={() => onLanguageChange("en")}>🇬🇧</button>
        <button type="button" lang="fa" dir="rtl" aria-label={language === "fa" ? "فارسی" : "Switch to Persian"} aria-pressed={language === "fa"} onClick={() => onLanguageChange("fa")}>🇮🇷</button>
      </div>}
    </header>

    <nav className={styles.tabs} aria-label="نماهای محیط کاری">
      {tabs.filter(tab => !employee || tab.id === "tools").map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
        <Icon size={18} aria-hidden="true" />{label}
      </button>)}
    </nav>

    {view === "coordination" && <>
      <div className={styles.panel}>
        <div className={styles.title}><Network aria-hidden="true" /><h2>نقشهٔ تحویل کار بین GPTها</h2></div>
        <div className={styles.orchestrator}><b dir="ltr">GPT-4</b><div><strong>هماهنگ‌کننده</strong>
          <p>وابستگی‌ها و نسخهٔ Core را تطبیق می‌دهد، مسئول مرحلهٔ بعد را مشخص می‌کند و شواهد تست، امنیت و استقرار را جداگانه بررسی می‌کند.</p></div></div>
        <ol className={styles.flow}>{steps.map(([agent, name, output]) => <li key={name}>
          <span className={styles.agent} dir="ltr">{agent}</span><strong>{name}</strong><details className={styles.stepDetails}><summary>جزئیات مرحله</summary><p>{output}</p></details>
        </li>)}</ol>
        <div className={styles.aux}>
          <p><b dir="ltr">GPT-6 → GPT-7 → GPT-6 → GPT-3</b><br />آماده‌سازی صفحه و درخواست تشخیص → تشخیص عناصر → بازسازی و اعتبارسنجی هندسه → اتصال به برنامه</p>
          <p><b dir="ltr">GPT-4 ↔ GPT-5</b><br />درخواست بازبینی امنیت → ارجاع اصلاح → بررسی مجدد</p>
          <p><b dir="ltr">GPT-4 → GPT-8</b><br />شواهد قابلیت و نسخهٔ تأییدشده برای تهیهٔ محتوا</p>
        </div>
        <a href={`${canonical}/orchestration/AGENT_HANDOFF_WORKFLOW.md`}>قرارداد تحویل کار در GitHub <ArrowUpRight size={15} /></a>
      </div>
      <div className={styles.panel}>
        <div className={styles.title}><GitPullRequest aria-hidden="true" /><h2>پیگیری هماهنگی از روی شواهد</h2></div>
        <div className={styles.aux}>
          <div><b>Importer · تحویل مشخصات</b><p>تحویل GPT-1 به GPT-2 مستند شده. شاهد قدیمی است و از آن وضعیت اجرای فعلی استنباط نمی‌شود.</p><a href="https://github.com/dehghoon/linkoteq-structural-importer/blob/main/handoffs/gpt1-to-gpt2.md">پروندهٔ تحویل در GitHub</a></div>
          <div><b>Core · تطبیق نسخه</b><p>{snapshot ? <span dir="ltr">{snapshot.latestAvailableVersion}</span> : "نسخه از سوابق Core خوانده می‌شود."} · ماتریس مهاجرت و موانع هر ابزار</p><a href={`${canonical}/orchestration/core-v06-migration/matrix-2026-11-13.md`}>ماتریس مهاجرت</a></div>
          <div><b>پروندهٔ هر ابزار</b><p>شاهد ثبت‌شده، بازبینی بعدی و نقش مسئول را در نمای توسعه ببینید.</p><button type="button" onClick={() => setView("tools")}>باز کردن توسعهٔ ابزارها</button></div>
        </div>
      </div>
    </>}

    {view === "tools" && <div className={styles.panel}>
      <div className={styles.title}><Boxes aria-hidden="true" /><h2>مراحل توسعهٔ ابزارها</h2></div>
      {failed ? <p role="alert">سوابق مخزن در دسترس نیست. صفحه را دوباره بارگذاری کنید.</p> : !snapshot ? <p role="status">در حال خواندن سوابق ابزارها…</p> : <>
        {employee && tools.length === 0 && <p>هنوز دسترسی Operations برای ابزاری به شما اختصاص داده نشده است.</p>}
        <p className={styles.muted}>نمای شواهد مخزن تا <bdi>{snapshot.inspectedAt}</bdi>. مرحلهٔ برجسته محل شاهد ثبت‌شده را نشان می‌دهد. نتیجهٔ تست آزمایشی، تأیید مالک و آزمون محیط اصلی جداگانه ثبت می‌شوند.</p>
        <div className={styles.toolPicker} aria-label="انتخاب ابزار">
          {tools.map(item => <button key={item.tool} type="button" dir="ltr" aria-pressed={selected === item.tool} onClick={() => setSelected(item.tool)}>{item.tool}</button>)}
        </div>
        {tool && evidence && <article className={styles.record}>
          <div className={styles.recordTop}><h3 dir="ltr">{tool.tool}</h3><a dir="ltr" href={`https://github.com/${tool.repository}`}>GitHub <ArrowUpRight size={15}/></a></div>
          {selected === "PDF to Model" && <>
            <p>مسیر پردازش هر PDF با GPT-6 شروع می‌شود: آماده‌سازی صفحه → درخواست تشخیص از GPT-7 → دریافت شواهد → ادامهٔ بازسازی در GPT-6. استخراج گرید، OCR و بررسی مقیاس در سمت GPT-6 است؛ این فهرست الزام به پایان همهٔ آن‌ها پیش از درخواست تشخیص ایجاد نمی‌کند.</p>
            <details><summary>پیش‌نیاز مستقل: لیبلینگ، آموزش و آماده‌سازی مدل تشخیص</summary>
              <p>این چرخه برای ساخت نسخهٔ قابل استفادهٔ مدل است و برای هر PDF جدید تکرار نمی‌شود.</p>
              <ol className={styles.flow}>{detectorPreparationStages.map(([agent, name, status]) => <li key={name}><span className={styles.agent} dir="ltr">{agent}</span><strong>{name}</strong><small>{status}</small></li>)}</ol>
            </details>
          </>}
          {drawingStages[selected] ? <ol className={styles.flow}>{drawingStages[selected].map(([agent, name, status]) =>
            <li key={name}><span className={styles.agent} dir="ltr">{agent}</span><strong>{name}</strong><small>{status}</small></li>
          )}</ol> : <ol className={styles.flow}>{steps.map(([agent, name], index) => <li key={name} data-evidence={evidence.stage === index}>
            <span className={styles.agent} dir="ltr">{agent}</span><strong>{name}</strong><small>{evidence.stage === index ? "شاهد ثبت‌شده" : "نیازمند بررسی این مرحله"}</small>
          </li>)}</ol>}
          {!employee && drawingStages[selected] && <section aria-label="اتصال لیبلینگ و PDF to Model" className={styles.next}>
            <strong>اتصال مشترک لیبلینگ و PDF to Model</strong>
            <p>لیبلینگ دستی → تأیید مالک → پذیرش مستقل GPT-7 → دیتاست → آموزش و ارزیابی → نسخهٔ تأییدشدهٔ تشخیص → شواهد تشخیص → بازسازی GPT-6</p>
            <p>پردازش هر PDF: آماده‌سازی صفحه در GPT-6 → ارسال صفحه و درخواست تشخیص به GPT-7 → تشخیص با مدل تأییدشده → بازگشت شواهد به GPT-6 → بازسازی هندسه.</p>
            <p>{detectionHandoff.status}</p>
            <p>در PDF to Model، دریافت و اعتبارسنجی شواهد پیش از تطبیق و بازسازی هندسه انجام می‌شود. برچسب دستی مستقیماً مدل سه‌بعدی نمی‌سازد؛ آموزش نیز برای هر PDF جدید تکرار نمی‌شود.</p>
            <a href={detectionHandoff.contract}>قرارداد مشترک StructuralDetectionEvidence v0.2</a>
            <p><a href="https://github.com/Linko-teq/linkoteq-drawing-reconstruction/blob/main/docs/UPLOAD_TO_3D_CONTRACT.md">قرارداد درخواست GPT-6 به GPT-7</a> · <a href="https://github.com/Linko-teq/linkoteq-drawing-reconstruction/blob/main/docs/RECONSTRUCTION_SPEC.md">مشخصات بازسازی و قرارداد فعال v0.2</a></p>
            <small>سند Upload to 3D هنوز ارجاع تاریخی v0.1 دارد؛ کلاس‌های فعال ستون، تیر و دیوار از قرارداد v0.2 پیروی می‌کنند.</small>
            <p><a href="https://github.com/Linko-teq/linkoteq-structural-detection/blob/main/project-status.json">وضعیت فرستنده GPT-7</a> · <a href="https://github.com/Linko-teq/linkoteq-drawing-reconstruction/blob/main/project-status.json">وضعیت گیرنده GPT-6</a></p>
            <button type="button" onClick={() => setSelected(selected === "Structural Labeling" ? "PDF to Model" : "Structural Labeling")}>نمایش همین اتصال در مسیر {selected === "Structural Labeling" ? "PDF to Model" : "Structural Labeling"}</button>
            <small>وضعیت بر پایهٔ بررسی مخازن در ۱ دسامبر ۲۰۲۶ است؛ تأیید قرارداد به معنی آماده‌بودن اجرای تولید نیست.</small>
          </section>}
          <p className={styles.observation}>{evidence.observation}</p>
          <dl className={styles.facts}>
            <div><dt>مرز فعلی Core</dt><dd dir="ltr">{tool.currentCore}</dd></div>
            <div><dt>هدف مهاجرت</dt><dd dir="ltr">{tool.targetCore}</dd></div>
            <div><dt>مسئول پیشنهادی بازبینی</dt><dd dir="ltr">{evidence.owner}</dd></div>
          </dl>
          <p className={styles.next}><strong>اقدام بعدی</strong><br />{evidence.next}</p>
          <div className={styles.links}>
            {tool.commit && tool.evidencePath && <a href={`https://github.com/${tool.repository}/blob/${tool.commit}/${tool.evidencePath}`}>شاهد کد · <bdi>{tool.commit.slice(0, 7)}</bdi></a>}
            {evidence.statusPath && <a href={`https://github.com/${tool.repository}/blob/main/${evidence.statusPath}`}>پروندهٔ وضعیت یا تحویل</a>}
          </div>
          {selected === "Structural Labeling" && <p><a href="/structural-labeling">باز کردن محیط لیبلینگ</a> · <a href="https://github.com/Linko-teq/linkoteq-structural-detection">مخزن دریافت GPT-7</a></p>}
          {selected === "Structural Labeling" && !employee && !previewSnapshot && <Gpt7IntegrationHealth token={token} />}
          {!employee && !previewSnapshot && <>
          <GitHubProgress key={tool.tool} token={token} tool={tool.tool} />
          <GitHubMaintenance key={tool.repository} token={token} repository={tool.repository} />
          </>}
        </article>}
      </>}
    </div>}

    {!employee && view === "github" && (previewSnapshot ? <div className={styles.panel}><h2>وضعیت و پاک‌سازی GitHub</h2><p>این بخش و همهٔ دکمه‌های مدیریت آن در نسخهٔ واقعی حفظ شده‌اند. داده‌ها و عملیات واقعی فقط پس از ورود مالک در دسترس‌اند.</p><a href="/admin/access-manager">باز کردن نسخهٔ کامل با ورود مالک</a></div> : <GitHubMaintenance token={token} />)}

    {view === "marketing" && <div className={styles.panel}>
      <div className={styles.title}><Megaphone aria-hidden="true" /><h2>گردش‌کار بازاریابی <bdi>GPT-8</bdi></h2></div>
      <div className={`${styles.toolPicker} ${styles.marketingTabs}`} aria-label="انتخاب گردش‌کار بازاریابی">
        <button type="button" aria-pressed={marketing === "overview"} onClick={() => setMarketing("overview")}>Overview</button>
        <button type="button" aria-pressed={marketing === "blog"} onClick={() => setMarketing("blog")}>وبلاگ و شبکه‌های اجتماعی</button>
        <button type="button" aria-pressed={marketing === "news"} onClick={() => setMarketing("news")}>اخبار فناوری</button>
        <button type="button" aria-pressed={marketing === "seo"} onClick={() => setMarketing("seo")}>سئو و گزارش هفتگی</button>
        <button type="button" aria-pressed={marketing === "competitors"} onClick={() => setMarketing("competitors")}>تحلیل رقبا</button>
        <button type="button" aria-pressed={marketing === "video"} onClick={() => setMarketing("video")}>ویدیو و آموزش</button>
        <button type="button" aria-pressed={marketing === "crm"} onClick={() => setMarketing("crm")}>Leads & CRM</button>
      </div>
      {marketing === "overview" && <MarketingOverview token={token} preview={!!previewSnapshot} onNavigate={setMarketing}/>}
      {marketing === "blog" && <>
        <ol className={styles.flow}>{["پیش‌نویس · دوشنبه و چهارشنبه ۹ صبح تورنتو", "بازبینی و انتشار دستی توسط مالک", "صف شبکه‌های اجتماعی · سه ساعت پس از انتشار", "Windsor.ai · بررسی نتیجه و لینک هر شبکه"].map(item => <li key={item}>{item}</li>)}</ol>
        <div dir="ltr" lang="en" className={styles.report}>{previewSnapshot ? <p>گزارش‌های واقعی پس از ورود مالک بارگذاری می‌شوند؛ این بخش حفظ شده است.</p> : <BlogReports token={token}/>}</div>
      </>}
      {marketing === "news" && <>
        <ol className={styles.flow}>{["خبر و منبع اولیه", "پیش‌نویس کپشن و طرح تصویر", "بازبینی و دستور انتشار مالک", "ثبت لینک پست و ویدیو"].map(item => <li key={item}>{item}</li>)}</ol>
        <div dir="ltr" lang="en" className={styles.report}>{previewSnapshot ? <p>گزارش‌های واقعی پس از ورود مالک بارگذاری می‌شوند؛ این بخش حفظ شده است.</p> : <NewsReports token={token}/>}</div>
      </>}
      {marketing === "seo" && <SeoWorkspace token={token} preview={!!previewSnapshot}/>}
      {marketing === "competitors" && <CompetitorWorkspace token={token} preview={!!previewSnapshot}/>}
      {marketing === "crm" && <CrmWorkspace token={token} preview={!!previewSnapshot}/>}
      {marketing === "video" && <>
        <WorkbookTutorials token={token} preview={!!previewSnapshot}/>
        <ol className={styles.flow}>{["انتخاب موضوع و تهیهٔ سناریو", "تحویل سناریو به Muse / Google Flow", "بازبینی پیش‌نمایش", "ثبت لینک خروجی یا آموزش"].map(item => <li key={item}>{item}</li>)}</ol>
        <p>وضعیت اتصال: اجرای خودکار Muse و Flow در این محیط تأیید نشده است. لینک‌های ثبت‌شدهٔ ویدیو در بخش اخبار قابل مشاهده‌اند.</p>
        <button type="button" onClick={() => setMarketing("news")}>نمایش لینک‌های ویدیو در اخبار</button>
      </>}
      <a href={`${canonical}/knowledge/gpt8/SCHEDULE_AND_APPROVALS.md`}>تقویم و قواعد انتشار <ArrowUpRight size={15} /></a>
    </div>}
  </section>;
}
