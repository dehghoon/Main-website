"use client";

import { FormEvent, useState } from "react";
import {
  calculateRcBeamProposal,
  DEFAULT_RC_BEAM_PROPOSAL_INPUTS,
  type RcBeamProposalInputs,
} from "@/lib/linkoteq-modules/rc-beam-proposal";
import styles from "../modules.module.css";

const fields: ReadonlyArray<[keyof RcBeamProposalInputs, string, string, string?]> = [
  ["spanM", "Simple span L", "m"],
  ["factoredUdlKnPerM", "Factored uniform load", "kN/m"],
  ["widthMm", "Section width b", "mm"],
  ["overallDepthMm", "Overall depth h", "mm"],
  ["coverMm", "Clear cover", "mm"],
  ["stirrupDiameterMm", "Stirrup diameter", "mm"],
  ["barDiameterMm", "Bottom bar diameter", "mm"],
  ["barCount", "Bottom bar count", "—", "1"],
  ["concreteStrengthMpa", "Concrete strength f′c", "MPa"],
  ["steelYieldMpa", "Steel yield strength fy", "MPa"],
  ["stressBlockFactor", "Preview stress-block factor", "—"],
  ["flexureResistanceFactor", "Flexure resistance factor", "—"],
  ["shearResistanceFactor", "Shear resistance factor", "—"],
];

const format = (value: number, digits = 2) => value.toLocaleString("en-CA", { maximumFractionDigits: digits });

export default function RcBeamProposal() {
  const [inputs, setInputs] = useState(DEFAULT_RC_BEAM_PROPOSAL_INPUTS);
  const [results, setResults] = useState(() => calculateRcBeamProposal(DEFAULT_RC_BEAM_PROPOSAL_INPUTS));
  const [error, setError] = useState("");

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setResults(calculateRcBeamProposal(inputs));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The preview calculation could not be completed.");
    }
  }

  function reset() {
    setInputs(DEFAULT_RC_BEAM_PROPOSAL_INPUTS);
    setResults(calculateRcBeamProposal(DEFAULT_RC_BEAM_PROPOSAL_INPUTS));
    setError("");
  }

  return <>
    <section className={styles.workspace} aria-label="Concrete beam module proposal workspace">
      <form className={styles.panel} onSubmit={run}>
        <h2>Section, reinforcement and demand</h2>
        <p className={styles.panelIntro}>Replace the spreadsheet grid with grouped member geometry, material, reinforcement and design-action inputs.</p>
        <div className={styles.inputGrid}>
          {fields.map(([key, label, unit, step]) => <label key={key}>
            <span>{label} ({unit})</span>
            <input type="number" value={inputs[key]} min="0" step={step ?? "any"}
              onChange={(event) => setInputs((current) => ({ ...current, [key]: Number(event.target.value) }))} required />
          </label>)}
        </div>
        <div className={styles.actions}>
          <button type="submit">Update results</button>
          <button type="button" onClick={reset}>Reset example</button>
        </div>
        {error && <p role="alert" className={styles.notice}>{error}</p>}
      </form>

      <section className={styles.panel} aria-live="polite">
        <div className={styles.resultsHeader}>
          <div><h2>Flexure and shear summary</h2><p className={styles.panelIntro}>Show calculated section parameters beside demand, resistance and utilization.</p></div>
          <span className={results.preliminaryStatus === "PASS" ? styles.statusPass : styles.statusReview}>{results.preliminaryStatus}</span>
        </div>
        <div className={styles.resultGrid}>
          <div className={styles.resultCard}><span>Effective depth d</span><strong>{format(results.effectiveDepthMm, 1)} mm</strong></div>
          <div className={styles.resultCard}><span>Bottom steel area As</span><strong>{format(results.steelAreaMm2, 0)} mm²</strong></div>
          <div className={styles.resultCard}><span>Moment demand / preview resistance</span><strong>{format(results.maximumMomentKnm)} / {format(results.previewMomentResistanceKnm)} kN·m</strong><span className={results.flexureUtilization <= 1 ? styles.statusPass : styles.statusReview}>{format(results.flexureUtilization * 100, 1)}% used</span></div>
          <div className={styles.resultCard}><span>Shear demand / concrete-only preview</span><strong>{format(results.maximumShearKn)} / {format(results.previewConcreteShearResistanceKn)} kN</strong><span className={results.shearUtilization <= 1 ? styles.statusPass : styles.statusReview}>{format(results.shearUtilization * 100, 1)}% used</span></div>
        </div>
        <div className={styles.formula}>
          <strong>Visible calculation trace</strong><br />
          As = nπdb²/4; a = Asfy/(αf′cb); preview Mr = ϕAsfy(d − a/2); preview Vc = ϕ·0.17√f′c·bd.
        </div>
      </section>
    </section>
    <p className={styles.notice}><strong>Review boundary.</strong> This generic formula preview is not assigned to an approved CSA, ACI or Eurocode profile. It omits ductility, minimum and maximum reinforcement, stirrup contribution, size effects, development, deflection, crack control, torsion, axial force and seismic detailing.</p>
  </>;
}
