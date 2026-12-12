import type { Metadata } from "next";
import ModuleProposalHeader from "../module-header";
import styles from "../modules.module.css";
import FilletWeldProposal from "./fillet-weld-proposal";

const title = "Fillet Weld Strength Module Proposal | Linkoteq";
const description = "Review the historical S16-09 fillet weld workbook arithmetic, inputs, results and calculation trace.";
const canonical = "https://www.linkoteq.com/knowledge/linkoteq-modules/fillet-weld-strength";
export const metadata: Metadata = {
  title, description, alternates: { canonical },
  robots: { index: false, follow: false },
  openGraph: { title, description, url: canonical },
};

export default function FilletWeldModulePage() {
  return <main className={styles.page}>
    <ModuleProposalHeader slug="fillet-weld-strength" />
    <FilletWeldProposal />
  </main>;
}
