import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_ORIGIN } from '@/lib/tool-discovery';
import { learningRobots } from '@/lib/learning/seo';
import { privateWorkbookPreview } from '@/lib/workbooks/assets';
import { workbooks } from '@/lib/workbooks/catalog';
import WorkbookBrowser from './workbook-browser';
import styles from '../learning.module.css';

const title = 'Structural Engineering Excel Calculators & Workbooks | Linkoteq';
const description = 'Browse structural Excel workbook summaries for wind, snow, steel, concrete, foundations and analysis.';
const canonical = `${SITE_ORIGIN}/learning/workbooks`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  robots: learningRobots(),
  openGraph: { title, description, url: canonical, type: 'website' },
};

export default function WorkbooksPage() {
  const privatePreviews = Object.fromEntries(workbooks.flatMap(({ id }) => {
    const src = privateWorkbookPreview(id);
    return src ? [[id, src]] : [];
  }));

  return (
    <main className={styles.page}>
      <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
        <Link href="/learning">Learning &amp; Resources</Link>
      </nav>
      <header className={styles.hero}>
        <h1>Structural Engineering Excel Workbooks</h1>
        <p>Find a workbook and see what goes in, where to read the results and which worked guides cover the same topic.</p>
        <p>Explore the relationship between calculation workbooks and <Link href="/knowledge/ai-structural-engineering">structural engineering automation</Link>.</p>
      </header>
      <WorkbookBrowser privatePreviews={privatePreviews} />
      <p className={styles.notice}>
        <small>
          <strong>Disclaimer.</strong> The engineer responsible for the calculations must independently verify workbook formulas
          and results against applicable codes and address any errors, including in workbooks with non-editable API integrations.
        </small>
      </p>
    </main>
  );
}
