import type { Metadata } from "next";
import { SITE_ORIGIN } from "@/lib/tool-discovery";
import { INTERNAL_CALCULATOR_URLS } from "@/lib/tool-access/catalog";
import ToolPreviewAnalytics from "../tool-preview-analytics";
import styles from "../tools.module.css";

const title = "Canadian Wind Load Calculator | Linkoteq";
const description = "Explore Linkoteq’s Beta wind load calculator for Canadian wind stations, building pressures and cladding coefficients.";
const canonical = `${SITE_ORIGIN}/tools/wind-load`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical },
  twitter: { card: 'summary', title, description },
};

export default function WindPreviewPage() {
  return (
    <main className={styles.shell}>
      <a className={styles.back} href="/tools">← Engineering tools</a>
      <header className={styles.intro}>
        <span className={styles.badge}>Beta</span>
        <h1>Canadian Wind Load Calculator</h1>
        <p>Choose a Canadian wind station and review reference pressures. The calculator includes low-rise, general static and components and cladding workflows.</p>
        <h2>Canadian wind loading calculation workflows</h2>
        <p>Review reference pressure inputs and distinguish overall building pressure calculations from components and cladding checks. Confirm project geometry, exposure and applicable code requirements before relying on results.</p>
        <p><a href="/tools/snow-load">Roof snow load calculator</a> · <a href="/learning/workbooks">Engineering workbooks</a></p>
        <ToolPreviewAnalytics toolKey="wind_load" trialDays={null} url={INTERNAL_CALCULATOR_URLS.wind_load} internalLabel="Open Wind Load Calculator" />
      <p><a href="/knowledge/ai-structural-engineering">Structural engineering workflow roadmap</a> · <a href="https://chatgpt.com/b/linkoteq" target="_blank" rel="noopener noreferrer">Ask Linkoteq AI</a></p>
      </header>
    </main>
  );
}
