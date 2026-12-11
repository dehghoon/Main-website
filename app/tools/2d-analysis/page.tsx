import type { Metadata } from "next";
import styles from "../tools.module.css";
import Analysis2DLaunch from "./analysis-launch";

const title = "Online 2D Structural Analysis for Beams, Frames and Trusses | Linkoteq";
const description = "Preview Linkoteq 2D Analysis for plane beams, frames and trusses, with loads, reactions, internal-force diagrams and deflections. Beta integration under review.";
const canonical = "https://www.linkoteq.com/tools/2d-analysis";
export const metadata: Metadata = {
  title, description, alternates: { canonical },
  openGraph: { title, description, url: canonical }, twitter: { card: "summary", title, description },
  robots: { index: true, follow: true },
};

export default function Analysis2DPreview() {
  return <main className={styles.shell}>
    <a className={styles.back} href="/tools">← Engineering tools</a>
    <header className={styles.intro}>
      <span className={styles.badge}>Beta · Integration under review</span>
      <h1>2D Structural Analysis for Beams, Frames and Trusses</h1>
      <p>Model plane beams, frames and trusses, apply supports and loads, and review reactions, axial and shear forces, bending moments and deflections.</p>
      <p>The workspace includes model import and export, Undo/Redo and report tools. It is based on the GPL-3.0 EduBeam application.</p>
      <p className={styles.warning}>For evaluation and feedback. Customer access is under review. Authorized owners and employees can open the workspace below. Do not rely on Beta results for professional engineering decisions.</p>
      <h2>Beam analysis and shear and bending moment diagrams</h2>
      <p>Define geometry, supports and loads, then review reactions, shear forces, bending moments and deflections. Analysis results are distinct from code-based member capacity checks.</p>
      <p><a href="/tools/w-section">Explore steel W-section verification</a> · <a href="/learning/workbooks">Engineering workbooks</a></p>
      <Analysis2DLaunch />
      <p><a href="/knowledge/documentation">Engineering documentation</a></p>
    </header>
  </main>;
}
