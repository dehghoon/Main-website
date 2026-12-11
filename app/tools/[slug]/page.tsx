import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { PUBLIC_TOOLS, SITE_ORIGIN, toolPreviewPath } from "@/lib/tool-discovery";
import { BETA_WARNING } from "@/lib/tool-access/catalog";
import ToolPreviewAnalytics from "../tool-preview-analytics";
import SeoSocialLinks from "@/app/components/SeoSocialLinks";
import styles from "../tools.module.css";

type Props = { params: Promise<{ slug: string }> };

function getTool(slug: string) {
  const tool = PUBLIC_TOOLS.find(item => item.slug === slug);
  if (!tool) notFound();
  return tool;
}

export const revalidate = 900;

export function generateStaticParams() {
  return PUBLIC_TOOLS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tool = getTool((await params).slug);
  const title = tool.slug === "snow-load" ? "Canadian Roof Snow Load Calculator | Linkoteq" : tool.slug === "w-section" ? "CSA S16 Steel W-Section Design Calculator | Linkoteq" : `${tool.name} | Linkoteq`;
  const canonical = SITE_ORIGIN + toolPreviewPath(tool);
  const image = `${SITE_ORIGIN}/tools/${tool.slug}-preview.jpg`;
  return {
    title,
    description: tool.description,
    alternates: { canonical },
    openGraph: {
      title,
      description: tool.description,
      url: canonical,
      images: [{ url: image, width: 1200, height: 630, alt: `${tool.name} preview` }],
    },
    twitter: { card: "summary_large_image", title, description: tool.description, images: [image] },
  };
}

export default async function ToolPreviewPage({ params }: Props) {
  const tool = getTool((await params).slug);
  return (
    <main className={styles.shell}>
      <a className={styles.back} href="/tools">← Engineering tools</a>
      <div className={styles.previewLayout}>
        <header className={styles.intro}>
          <span className={styles.badge}>{tool.trialDays ? `${tool.trialDays}-day Trial` : "Beta"}</span>
          <h1>{tool.name}</h1>
          <p>{tool.description}</p>
          <p>See how this tool fits into our <a href="/knowledge/ai-structural-engineering">connected structural modeling and engineering calculation roadmap</a>.</p>
          <ToolPreviewAnalytics key={tool.key} toolKey={tool.key} trialDays={tool.trialDays} url={tool.url} />
        </header>
        <figure className={styles.model}>
          <ul className={styles.workspaceControls} aria-label="Selected workspace controls">
            {tool.workspaceControls.map((control) => <li key={control}>{control}</li>)}
          </ul>
          <Image src={tool.artwork.src} alt={tool.artwork.alt} width={900} height={600} unoptimized priority />
          <figcaption>Stylized view of the tool with selected workspace controls.</figcaption>
        </figure>
      </div>
      {tool.preview && (
          <section className={styles.example} aria-labelledby="example-title">
            <span className={styles.badge}>Sample calculation</span>
            <h2 id="example-title">{tool.preview.title}</h2>
            <h3>Selected inputs</h3>
            <dl className={styles.inputs}>
              {tool.preview.inputs.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            <dl className={styles.result}>
              <dt>{tool.preview.resultLabel}</dt><dd>{tool.preview.result}</dd>
            </dl>
            <p className={styles.note}>{tool.preview.detail} For illustration only.</p>
            <a className={styles.back} href={tool.preview.source}>View the sample source</a>
          </section>
      )}
      {!tool.trialDays && <p className={styles.warning}>{BETA_WARNING}</p>}
      {tool.slug === "snow-load" && <section className={styles.example}><h2>Canadian roof snow load calculation</h2><p>Distinguish ground snow load from specified roof snow load. Review the NBCC 2020 example above for the role of rain, roof geometry and exposure factors. Project-specific inputs and engineering verification remain necessary.</p><a href="/learning/workbooks">Explore structural engineering workbooks</a></section>}
      {tool.slug === "w-section" && <section className={styles.example}><h2>Steel beam and W-section verification</h2><p>Review member inputs and utilization under the stated CSA S16 benchmark. Member verification is not a universal beam span sizing table; loading, restraint and applicable limit states must be considered separately.</p><a href="/tools/2d-analysis">Explore structural analysis and internal forces</a></section>}
      <section className={styles.example}><h2>Questions about this engineering tool?</h2><p>Ask the Linkoteq information assistant about documented inputs, outputs, access and limitations. It does not certify engineering designs.</p><a href="https://chatgpt.com/b/linkoteq" target="_blank" rel="noopener noreferrer">Ask Linkoteq AI</a></section>
      <SeoSocialLinks path={toolPreviewPath(tool)} />
    </main>
  );
}
