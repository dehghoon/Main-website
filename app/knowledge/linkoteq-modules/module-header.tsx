import { getLinkoteqModuleProposal } from "@/lib/linkoteq-modules/catalog";
import styles from "./modules.module.css";

export default function ModuleProposalHeader({ slug }: { slug: string }) {
  const module = getLinkoteqModuleProposal(slug);
  if (!module) return null;
  return <>
    <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
      <a href="/">Home</a><span aria-hidden="true">/</span>
      <a href="/knowledge/linkoteq-modules">Linkoteq Modules</a><span aria-hidden="true">/</span>
      <span aria-current="page">{module.title}</span>
    </nav>
    <header className={styles.hero}>
      <div>
        <span className={styles.eyebrow}>{module.category} · Input-to-results proposal</span>
        <h1>{module.title}</h1>
        <p>{module.summary}</p>
      </div>
      <aside className={styles.heroAside}>
        <strong>Source workbook</strong>
        <span>{module.sourceWorkbook}</span>
      </aside>
    </header>
  </>;
}
