import type { Metadata } from "next";
import ModuleProposalHeader from "../module-header";
import styles from "../modules.module.css";
import RcBeamProposal from "./rc-beam-proposal";

const title = "RC Flexure and Shear Module Page Proposal | Linkoteq";
const description = "Review the proposed input-to-results layout for the Linkoteq RC Flexure and Shear Capacity workbook.";
const canonical = "https://www.linkoteq.com/knowledge/linkoteq-modules/rc-flexure-and-shear";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  robots: { index: false, follow: false },
  openGraph: { title, description, url: canonical },
};

export default function RcBeamModuleProposalPage() {
  return <main className={styles.page}>
    <ModuleProposalHeader slug="rc-flexure-and-shear" />
    <RcBeamProposal />
  </main>;
}
