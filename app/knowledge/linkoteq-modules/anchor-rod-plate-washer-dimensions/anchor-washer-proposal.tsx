"use client";

import { useState } from "react";
import { calculateAnchorWasherProposal, DEFAULT_ANCHOR_WASHER_INPUTS, type AnchorWasherInputs } from "@/lib/linkoteq-modules/anchor-washer-proposal";
import styles from "../modules.module.css";

type Key = keyof AnchorWasherInputs;
type Draft = Record<Key, string>;
const groups: ReadonlyArray<{ title: string; fields: ReadonlyArray<[Key, string, string]> }> = [
  { title: "Geometry", fields: [
    ["rodDiameterMm", "Anchor rod diameter", "mm"],
    ["plateSideMm", "Selected square plate side X", "mm"],
  ] },
  { title: "Material strengths and resistance factors", fields: [
    ["rodYieldMpa", "Rod yield strength", "MPa"],
    ["plateYieldMpa", "Plate yield strength", "MPa"],
    ["concreteStrengthMpa", "Concrete strength", "MPa"],
    ["concreteFactor", "Concrete factor φc", "—"],
    ["steelFactor", "Rod factor φs", "—"],
  ] },
];
const keys = groups.flatMap(group => group.fields.map(field => field[0]));
const example = (): Draft => Object.fromEntries(keys.map(key => [key, String(DEFAULT_ANCHOR_WASHER_INPUTS[key])])) as Draft;
const format = (value: number) => value.toLocaleString("en-CA", { maximumFractionDigits: 3 });

export default function AnchorWasherProposal() {
  const [draft, setDraft] = useState<Draft>(example);
  let results: ReturnType<typeof calculateAnchorWasherProposal> | undefined;
  let error = "";
  try {
    if (keys.some(key => draft[key].trim() === "")) throw new Error("Enter a value in every input.");
    results = calculateAnchorWasherProposal(Object.fromEntries(keys.map(key => [key, Number(draft[key])])) as AnchorWasherInputs);
  } catch (reason) {
    error = reason instanceof Error ? reason.message : "The preview could not be calculated.";
  }
  return <>
    <section className={styles.workspace} aria-label="Anchor rod plate washer module proposal workspace">
      <form className={styles.panel} onSubmit={event => event.preventDefault()}>
        <h2>Inputs</h2>
        <p className={styles.panelIntro}>Code edition not identified in the source worksheet. The hole diameter follows the source's fixed 2 mm allowance. Results update immediately.</p>
        {groups.map(group => <section key={group.title}>
          <h3>{group.title}</h3>
          <div className={styles.inputGrid}>
            {group.fields.map(([key, label, unit]) => <label key={key}>
              <span>{label} ({unit})</span>
              <input type="number" step="any" required value={draft[key]}
                onChange={event => setDraft(current => ({ ...current, [key]: event.target.value }))} />
            </label>)}
          </div>
        </section>)}
        <div className={styles.actions}><button type="button" onClick={() => setDraft(example())}>Reset workbook example</button></div>
        {error && <p className={styles.notice} role="alert">{error}</p>}
      </form>
      <section className={styles.panel} aria-live="polite">
        <div className={styles.resultsHeader}>
          <div><h2>Results</h2><p className={styles.panelIntro}>Calculated dimensions and intermediate worksheet values.</p></div>
          <span className={styles.badge}>Formula preview</span>
        </div>
        {results ? <>
          <div className={styles.resultGrid}>
            <div className={styles.resultCard}><span>Calculated square plate side</span><strong>{format(results.requiredSideMm)} mm</strong></div>
            <div className={styles.resultCard}><span>Calculated plate thickness</span><strong>{format(results.thicknessMm)} mm</strong></div>
            <div className={styles.resultCard}><span>Hole diameter</span><strong>{format(results.holeDiameterMm)} mm</strong></div>
            <div className={styles.resultCard}><span>Rod force (converted to kN)</span><strong>{format(results.rodForceN / 1000)} kN</strong></div>
            <div className={styles.resultCard}><span>Required bearing area</span><strong>{format(results.requiredAreaMm2)} mm²</strong></div>
            <div className={styles.resultCard}><span>Pressure on selected plate</span><strong>{format(results.pressureMpa)} MPa</strong></div>
          </div>
          <div className={styles.formula}>
            <strong>Calculation trace</strong><br />
            Hole diameter = d + 2 mm = {format(results.holeDiameterMm)} mm.<br />
            Br = 0.85 φc f&apos;c = {format(results.bearingMpa)} MPa.<br />
            Rod force = π(d / 2)² φs fy = {format(results.rodForceN)} N.<br />
            Required bearing area = rod force / Br = {format(results.requiredAreaMm2)} mm².<br />
            Required side = √(required area + circular hole area) = {format(results.requiredSideMm)} mm.<br />
            Net selected area = X² − circular hole area = {format(results.netAreaMm2)} mm².<br />
            P = rod force / net area = {format(results.pressureMpa)} MPa; w = P × X = {format(results.lineLoadNPerMm)} N/mm.<br />
            M = 0.5 w ((X − hole diameter) / 2)² = {format(results.momentNmm)} N·mm.<br />
            Thickness = √(M / (0.9 × plate yield strength × 0.25 × X)) = {format(results.thicknessMm)} mm.
          </div>
        </> : <p className={styles.notice}>Results unavailable until all inputs are valid.</p>}
      </section>
    </section>
    <p className={styles.notice}><strong>Not approved for professional engineering use.</strong> The source does not identify a verified standard or edition. It assumes a square plate, centered circular hole, gross rod area, fixed 2 mm hole allowance and a simplified strip model. The plate-thickness equation retains its fixed 0.9 factor independently of the editable rod factor. It does not establish a complete anchor connection design, concrete breakout, edge effects, thread area, load combinations, detailing, or adequacy. No PASS/FAIL verdict is given. Material strengths are manual inputs; no grade table is reproduced. <a href="/learning/workbooks/anchor-rod-plate-washer-dimensions">Source workbook information</a>.</p>
  </>;
}
