"use client";

import { FormEvent, useState } from "react";
import {
  calculateWindProposal,
  DEFAULT_WIND_PROPOSAL_INPUTS,
  type WindProposalInputs,
} from "@/lib/linkoteq-modules/wind-proposal";
import styles from "../modules.module.css";

const fields: ReadonlyArray<[keyof WindProposalInputs, string, string]> = [
  ["velocity", "Basic wind speed V", "m/s"],
  ["kz", "Exposure coefficient Kz", "—"],
  ["kzt", "Topographic factor Kzt", "—"],
  ["kd", "Directionality factor Kd", "—"],
  ["gustFactor", "Gust-effect factor G", "—"],
  ["externalCoefficient", "External coefficient Cp", "—"],
  ["internalCoefficient", "Internal coefficient GCpi", "—"],
  ["buildingWidth", "Projected width", "m"],
  ["buildingHeight", "Mean roof height", "m"],
];

const format = (value: number, digits = 3) => value.toLocaleString("en-CA", { maximumFractionDigits: digits });

export default function WindProposal() {
  const [inputs, setInputs] = useState(DEFAULT_WIND_PROPOSAL_INPUTS);
  const [results, setResults] = useState(() => calculateWindProposal(DEFAULT_WIND_PROPOSAL_INPUTS));
  const [error, setError] = useState("");

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setResults(calculateWindProposal(inputs));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The preview calculation could not be completed.");
    }
  }

  function reset() {
    setInputs(DEFAULT_WIND_PROPOSAL_INPUTS);
    setResults(calculateWindProposal(DEFAULT_WIND_PROPOSAL_INPUTS));
    setError("");
  }

  return <>
    <section className={styles.workspace} aria-label="Wind module proposal workspace">
      <form className={styles.panel} onSubmit={run}>
        <h2>Wind and building inputs</h2>
        <p className={styles.panelIntro}>Group workbook inputs by design basis, pressure coefficients and projected building geometry.</p>
        <div className={styles.inputGrid}>
          {fields.map(([key, label, unit]) => <label key={key}>
            <span>{label} ({unit})</span>
            <input
              type="number"
              value={inputs[key]}
              step="any"
              onChange={(event) => setInputs((current) => ({ ...current, [key]: Number(event.target.value) }))}
              required
            />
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
          <div><h2>Pressure and force summary</h2><p className={styles.panelIntro}>Keep governing outputs visible while inputs are revised.</p></div>
          <span className={styles.badge}>Formula preview</span>
        </div>
        <div className={styles.resultGrid}>
          <div className={styles.resultCard}><span>Velocity pressure qz</span><strong>{format(results.velocityPressureKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>External pressure</span><strong>{format(results.externalPressureKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>Internal pressure</span><strong>{format(results.internalPressureKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>Signed net pressure</span><strong>{format(results.netPressureKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>Projected area</span><strong>{format(results.projectedAreaM2, 1)} m²</strong></div>
          <div className={styles.resultCard}><span>Preliminary resultant</span><strong>{format(results.preliminaryForceKn, 1)} kN</strong></div>
        </div>
        <div className={styles.formula}>
          <strong>Visible calculation trace</strong><br />
          qz = 0.613 Kz Kzt Kd V²; external = qz(GCp); internal = qz(GCpi); net = external − internal.
        </div>
      </section>
    </section>
    <p className={styles.notice}><strong>Review boundary.</strong> This page demonstrates the proposed interaction and a limited pressure formula only. It does not reproduce every workbook tab, load case, enclosure scenario, code check or report and is not an engineering result.</p>
  </>;
}
