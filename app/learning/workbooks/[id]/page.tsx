import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SITE_ORIGIN } from '@/lib/tool-discovery';
import { learningRobots } from '@/lib/learning/seo';
import { learningResources } from '@/lib/learning/catalog';
import { getWorkbook, workbookCategories, workbookPath } from '@/lib/workbooks/catalog';
import { privateWorkbookPreview, workbookAsset } from '@/lib/workbooks/assets';
import {publishedTutorials} from '@/lib/workbooks/tutorials';
import WorkbookPreview from '../workbook-preview';
import SeoSocialLinks from '@/app/components/SeoSocialLinks';
import WorkbookDownload from './download';
import learningStyles from '../../learning.module.css';
import styles from '../workbooks.module.css';

type Props = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const workbook = getWorkbook(id);
  if (!workbook) notFound();
  const title = `${workbook.title} Excel Workbook | Linkoteq`;
  const description = `${workbook.title} Excel workbook. ${workbook.summary}`;
  const canonical = SITE_ORIGIN + workbookPath(id);
  const preview = localWorkbookPreview(id);
  const images = preview ? [{ url: SITE_ORIGIN + preview.src, alt: `${workbook.title} — ${preview.kind === 'worksheet' ? 'worksheet excerpt' : 'illustrated workbook guide'}` }] : undefined;
  return {
    title,
    description,
    alternates: { canonical },
    robots: learningRobots(),
    openGraph: { title, description, url: canonical, type: 'website', images },
    twitter: { card: images ? 'summary_large_image' : 'summary', title, description, images: images?.map(image => image.url) },
  };
}

export default async function WorkbookPage({ params }: Props) {
  const { id } = await params;
  const workbook = getWorkbook(id);
  if (!workbook) notFound();

  const tutorials=await publishedTutorials(id);
  const hasGuide = Boolean(workbook.inputs && workbook.outputs);
  const configured = Boolean(process.env.WORKBOOK_GITHUB_TOKEN);
  const download = workbookAsset(id, 'workbook');
  const guides = learningResources.filter(({ id, guideHref }) => guideHref && workbook.guides.includes(id));

  const canonical = SITE_ORIGIN + workbookPath(id);
  const schema = { "@context": "https://schema.org", "@type": "WebPage", name: `${workbook.title} Excel Workbook`, description: workbook.summary, url: canonical, isPartOf: { "@type": "CollectionPage", name: "Structural Engineering Excel Workbooks", url: SITE_ORIGIN + "/learning/workbooks" } };
  return (
    <main className={learningStyles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <nav className={learningStyles.breadcrumbs} aria-label="Breadcrumb">
        <Link href="/learning">Learning &amp; Resources</Link>
        <span aria-hidden="true">/</span>
        <Link href="/learning/workbooks">Calculation Workbooks</Link>
      </nav>
      <header className={learningStyles.hero}>
        <p>{workbookCategories[workbook.category]}</p>
        <h1>{workbook.title} Excel Workbook</h1>
        <p>{workbook.summary}</p>
        {workbook.keywords.length > 0 && <p>Topics · {workbook.keywords.join(', ')}</p>}
      </header>
      <section className={styles.detail} aria-labelledby="workbook-preview">
        <h2 id="workbook-preview">Worksheet preview</h2>
        <WorkbookPreview id={id} privatePreview={privateWorkbookPreview(id)} />
      </section>
      <section className={styles.detail} aria-labelledby="workbook-tour">
        <h2 id="workbook-tour">{hasGuide ? 'How to use this workbook' : 'Workbook availability'}</h2>
        {hasGuide && <div className={styles.grid}>
          <div className={styles.card}><h3>Where to start</h3><p>{workbook.inputs}</p></div>
          <div className={styles.card}><h3>Where to find the results</h3><p>{workbook.outputs}</p></div>
        </div>}
        {workbook.note && <p>{workbook.note}</p>}
        {!hasGuide && <p>Worksheet instructions are unavailable for this file.</p>}
        {hasGuide && workbook.category !== 'references' &&
          <p>Workbook calculations have not been verified. Check the applicable code edition and assumptions.</p>}
        <WorkbookDownload id={id} available={Boolean(download && configured)} />
      </section>
      <section className={styles.detail}><h2>Related engineering resources</h2><p><Link href="/learning/workbooks">Browse structural engineering Excel workbooks</Link> or explore our <Link href="/knowledge/ai-structural-engineering">engineering calculation automation roadmap</Link>.</p></section>
      {guides.length > 0 && <section className={styles.detail} aria-labelledby="related-guides">
        <h2 id="related-guides">Related worked guides</h2>
        <ul>{guides.map((guide) => <li key={guide.id}><Link href={guide.guideHref!}>{guide.title}</Link></li>)}</ul>
      </section>}
      {tutorials.length>0&&<section className={styles.detail}><h2>Video tutorials</h2>{tutorials.map(t=><article key={t.id}><h3>{t.title}</h3><ul>{t.links.map(l=><li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">Watch on {l.platform}</a></li>)}</ul></article>)}<Link href="/learning/tutorials">All Linkoteq Tutorials</Link></section>}
      <SeoSocialLinks path={workbookPath(id)} />
    </main>
  );
}
