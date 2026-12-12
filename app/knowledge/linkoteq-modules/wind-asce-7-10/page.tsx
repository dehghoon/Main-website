import type { Metadata } from "next";
import ModuleProposalHeader from "../module-header";
import styles from "../modules.module.css";
import WindProposal from "./wind-proposal";

const title = "Wind Loads Module Page Proposal | Linkoteq";
const description = "Review the proposed input-to-results layout for the Linkoteq ASCE 7-10 Wind Loads workbook.";
const canonical = "https://www.linkoteq.com/knowledge/linkoteq-modules/wind-asce-7-10";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  robots: { index: false, follow: false },
  openGraph: { title, description, url: canonical },
};

export default function WindModuleProposalPage() {
  return <main className={styles.page}>
    <ModuleProposalHeader slug="wind-asce-7-10" />
    <WindProposal />
  </main>;
}
