import type { Metadata } from "next";
import ModuleProposalHeader from "../module-header";
import styles from "../modules.module.css";
import SnowProposal from "./snow-proposal";

const title = "Roof Snow and Drift Module Page Proposal | Linkoteq";
const description = "Review the proposed input-to-results layout for the Linkoteq Roof Snow and Drift workbook.";
const canonical = "https://www.linkoteq.com/knowledge/linkoteq-modules/roof-snow-and-drift";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  robots: { index: false, follow: false },
  openGraph: { title, description, url: canonical },
};

export default function SnowModuleProposalPage() {
  return <main className={styles.page}>
    <ModuleProposalHeader slug="roof-snow-and-drift" />
    <SnowProposal />
  </main>;
}
