import type { Metadata } from "next";
import ModuleProposalHeader from "../module-header";
import styles from "../modules.module.css";
import SteelBeamProposal from "./steel-beam-proposal";

const title = "Steel Beam Selection Module Page Proposal | Linkoteq";
const description = "Review the proposed input-to-results layout for the Linkoteq Steel Beam Selection workbook.";
const canonical = "https://www.linkoteq.com/knowledge/linkoteq-modules/steel-beam-selection";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  robots: { index: false, follow: false },
  openGraph: { title, description, url: canonical },
};

export default function SteelBeamModuleProposalPage() {
  return <main className={styles.page}>
    <ModuleProposalHeader slug="steel-beam-selection" />
    <SteelBeamProposal />
  </main>;
}
