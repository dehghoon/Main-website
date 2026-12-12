"use client";

import { FormEvent, useState } from "react";
import {
  calculateSnowProposal,
  DEFAULT_SNOW_PROPOSAL_INPUTS,
  type SnowProposalInputs,
} from "@/lib/linkoteq-modules/snow-proposal";
import styles from "../modules.module.css";

const fields: ReadonlyArray<[keyof SnowProposalInputs, string, string]> = [
  ["groundSnowKpa", "Ground snow load Ss", "kPa"],
  ["rainLoadKpa", "Associated rain load Sr", "kPa"],
  ["importanceFactor", "Importance factor Is", "—"],
  ["basicFactor", "Basic roof factor Cb", "—"],
  ["windExposureFactor", "Wind exposure factor Cw", "—"],
  ["slopeFactor", "Slope factor Cs", "—"],
  ["accumulationFactor", "Accumulation factor Ca", "—"],
  ["tributaryWidthM", "Tributary width", "m"],
];

const format = (value: number, digits = 3) => value.toLocaleString("en-CA", { maximumFractionDigits: digits });

export default function SnowProposal() {
  const [inputs, setInputs] = useState(DEFAULT_SNOW_PROPOSAL_INPUTS);
  const [results, setResults] = useState(() => calculateSnowProposal(DEFAULT_SNOW_PROPOSAL_INPUTS));
  const [condition, setCondition] = useState("Uniform roof");
  const [error, setError] = useState("");

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setResults(calculateSnowProposal(inputs));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The preview calculation could not be completed.");
    }
  }

  function reset() {
    setInputs(DEFAULT_SNOW_PROPOSAL_INPUTS);
    setCondition("Uniform roof");
    setResults(calculateSnowProposal(DEFAULT_SNOW_PROPOSAL_INPUTS));
    setError("");
  }

  return <>
    <section className={styles.workspace} aria-label="Snow module proposal workspace">
      <form className={styles.panel} onSubmit={run}>
        <h2>Climate and roof inputs</h2>
        <p className={styles.panelIntro}>Choose a workbook condition, then keep climate data, roof factors and load conversion in one input panel.</p>
        <div className={styles.inputGrid}>
          <label><span>Roof condition</span><select value={condition} onChange={(event) => setCondition(event.target.value)}>
            <option>Uniform roof</option><option>Parapet accumulation</option><option>Lower-roof drift</option>
          </select></label>
          {fields.map(([key, label, unit]) => <label key={key}>
            <span>{label} ({unit})</span>
            <input type="number" value={inputs[key]} min="0" step="any"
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
          <div><h2>{condition} summary</h2><p className={styles.panelIntro}>Show the factored roof pressure and a framing-ready line-load preview together.</p></div>
          <span className={styles.badge}>Formula preview</span>
        </div>
        <div className={styles.resultGrid}>
          <div className={styles.resultCard}><span>Balanced snow component</span><strong>{format(results.balancedSnowComponentKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>After accumulation factor</span><strong>{format(results.accumulatedSnowComponentKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>Specified roof snow load</span><strong>{format(results.specifiedRoofLoadKpa)} kPa</strong></div>
          <div className={styles.resultCard}><span>Preliminary line load</span><strong>{format(results.preliminaryLineLoadKnPerM)} kN/m</strong></div>
        </div>
        <div className={styles.formula}>
          <strong>Visible calculation trace</strong><br />
          S = Is [Ss (Cb Cw Cs Ca) + Sr]; preliminary line load = S × tributary width.
        </div>
      </section>
    </section>
    <p className={styles.notice}><strong>Review boundary.</strong> The condition selector demonstrates the proposed workbook navigation. Geometry-derived drift factors, distributions, minimum loads and code clauses are not implemented in this UI proposal.</p>
  </>;
}
