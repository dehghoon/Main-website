"use client";

import { useState } from "react";
import { calculateFilletWeldProposal, DEFAULT_FILLET_WELD_INPUTS, type FilletWeldInputs } from "@/lib/linkoteq-modules/fillet-weld-proposal";
import styles from "../modules.module.css";

type Key = keyof FilletWeldInputs;
type Draft = Record<Key, string>;
const groups: ReadonlyArray<{ title: string; fields: ReadonlyArray<[Key, string, string]> }> = [
  { title: "Weld geometry", fields: [
    ["lengthMm", "Weld length L", "mm"],
    ["legMm", "Fillet leg D", "mm"],
    ["angleDeg", "Load orientation angle θ", "°"],
  ] },
  { title: "Materials and factors", fields: [
    ["baseUltimateMpa", "Base metal ultimate strength Fu", "MPa"],
    ["electrodeUltimateMpa", "Electrode ultimate strength Xu", "MPa"],
    ["resistanceFactor", "Workbook resistance factor φw", "—"],
    ["orientationFactor", "Multi-orientation factor Mw", "—"],
  ] },
];
const keys = groups.flatMap(group => group.fields.map(field => field[0]));
const example = (): Draft => Object.fromEntries(keys.map(key => [key, String(DEFAULT_FILLET_WELD_INPUTS[key])])) as Draft;
const format = (value: number) => value.toLocaleString("en-CA", { maximumFractionDigits: 3 });

export default function FilletWeldProposal() {
  const [draft, setDraft] = useState<Draft>(example);
  let results: ReturnType<typeof calculateFilletWeldProposal> | undefined;
  let error = "";
  try {
    if (keys.some(key => draft[key].trim() === "")) throw new Error("Enter a value in every input.");
    results = calculateFilletWeldProposal(Object.fromEntries(keys.map(key => [key, Number(draft[key])])) as FilletWeldInputs);
  } catch (reason) {
    error = reason instanceof Error ? reason.message : "The preview could not be calculated.";
  }
  return <>
    <section className={styles.workspace} aria-label="Fillet weld module proposal workspace">
      <form className={styles.panel} onSubmit={event => event.preventDefault()}>
        <h2>Inputs</h2>
        <p className={styles.panelIntro}>Historical CSA S16-09 reference as labeled in the source workbook; not a current-code design check. Values update immediately.</p>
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
          <div><h2>Results</h2><p className={styles.panelIntro}>Arithmetic reproduction of the two source resistance outputs.</p></div>
          <span className={styles.badge}>Formula preview</span>
        </div>
        {results ? <>
          <div className={styles.resultGrid}>
            <div className={styles.resultCard}><span>Weld resistance</span><strong>{format(results.weldKn)} kN</strong></div>
            <div className={styles.resultCard}><span>Base metal resistance</span><strong>{format(results.baseKn)} kN</strong></div>
            <div className={styles.resultCard}><span>Lower of two values (UI comparison only)</span><strong>{format(results.lowerPreviewKn)} kN</strong></div>
            <div className={styles.resultCard}><span>Effective throat</span><strong>{format(results.throatMm)} mm</strong></div>
            <div className={styles.resultCard}><span>Weld resistance per unit length</span><strong>{format(results.weldNPerMm)} N/mm</strong></div>
            <div className={styles.resultCard}><span>Base resistance per unit length</span><strong>{format(results.baseNPerMm)} N/mm</strong></div>
          </div>
          <div className={styles.formula}>
            <strong>Calculation trace</strong><br />
            sin θ = {format(results.sine)}; t = D / √2 = {format(results.throatMm)} mm.<br />
            r_w = 0.67 φw t Xu (1 + 0.5 sin(θ)^1.5) Mw = {format(results.weldNPerMm)} N/mm.<br />
            r_b = 0.67 φw D Fu = {format(results.baseNPerMm)} N/mm.<br />
            R_w = r_w L / 1000 = {format(results.weldKn)} kN; R_b = r_b L / 1000 = {format(results.baseKn)} kN.
          </div>
        </> : <p className={styles.notice}>Results unavailable until all inputs are valid.</p>}
      </section>
    </section>
    <p className={styles.notice}><strong>Not approved for professional engineering use.</strong> The source labels its basis as S16-09, page 3-40. The workbook arithmetic retains both its fixed 0.67 multiplier and editable φw; their code applicability has not been independently established. The assumed input units are mm, MPa and degrees, consistent with the source output units. This preview does not check weld detailing, minimum or maximum sizes, effective length, load demand, connection geometry or current code requirements. Material strengths and Mw are manual inputs, not a verified electrode or orientation table. The lower value is a comparison, not a PASS/FAIL verdict. <a href="/learning/workbooks/fillet-weld-strength">Source workbook information</a>.</p>
  </>;
}
