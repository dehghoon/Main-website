import type { Metadata } from "next";
import ModuleProposalHeader from "../module-header";
import styles from "../modules.module.css";
import AnchorWasherProposal from "./anchor-washer-proposal";

const title = "Anchor Rod Plate Washer Dimensions Module Proposal | Linkoteq";
const description = "Review the historical worksheet's anchor rod and square plate washer dimension arithmetic, with manual material inputs.";
const canonical = "https://www.linkoteq.com/knowledge/linkoteq-modules/anchor-rod-plate-washer-dimensions";
export const metadata: Metadata = {
  title, description, alternates: { canonical },
  robots: { index: false, follow: false },
  openGraph: { title, description, url: canonical },
};

export default function AnchorWasherModulePage() {
  return <main className={styles.page}>
    <ModuleProposalHeader slug="anchor-rod-plate-washer-dimensions" />
    <AnchorWasherProposal />
  </main>;
}
