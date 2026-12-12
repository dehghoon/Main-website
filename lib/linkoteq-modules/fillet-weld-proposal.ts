export type FilletWeldInputs = {
  lengthMm: number;
  baseUltimateMpa: number;
  electrodeUltimateMpa: number;
  angleDeg: number;
  legMm: number;
  resistanceFactor: number;
  orientationFactor: number;
};

export const DEFAULT_FILLET_WELD_INPUTS: FilletWeldInputs = {
  lengthMm: 127, baseUltimateMpa: 450, electrodeUltimateMpa: 550,
  angleDeg: 0, legMm: 20, resistanceFactor: 0.67, orientationFactor: 1,
};

// Reproduction of the source workbook's arithmetic, not a verified CSA design procedure.
export function calculateFilletWeldProposal(input: FilletWeldInputs) {
  if (Object.values(input).some(value => !Number.isFinite(value))) {
    throw new Error("All seven inputs must be finite numbers.");
  }
  const { lengthMm, baseUltimateMpa, electrodeUltimateMpa, angleDeg, legMm,
    resistanceFactor, orientationFactor } = input;
  if (lengthMm <= 0 || baseUltimateMpa <= 0 || electrodeUltimateMpa <= 0 || legMm <= 0) {
    throw new Error("Length, leg size and material strengths must be greater than zero.");
  }
  if (angleDeg < 0 || angleDeg > 90) throw new Error("Angle must be between 0 and 90 degrees.");
  if (resistanceFactor <= 0 || resistanceFactor > 1 || orientationFactor <= 0 || orientationFactor > 1) {
    throw new Error("Both factors must be greater than zero and no more than one.");
  }
  const sine = Math.sin(angleDeg * Math.PI / 180);
  const throatMm = legMm / Math.sqrt(2);
  const weldNPerMm = 0.67 * resistanceFactor * throatMm * electrodeUltimateMpa *
    (1 + 0.5 * sine ** 1.5) * orientationFactor;
  const baseNPerMm = 0.67 * resistanceFactor * legMm * baseUltimateMpa;
  const weldKn = weldNPerMm * lengthMm / 1000;
  const baseKn = baseNPerMm * lengthMm / 1000;
  // Added UI comparison only; not a separate output or design verdict in the workbook.
  const lowerPreviewKn = Math.min(weldKn, baseKn);
  const result = { sine, throatMm, weldNPerMm, baseNPerMm, weldKn, baseKn, lowerPreviewKn };
  if (Object.values(result).some(value => !Number.isFinite(value))) throw new Error("The result is outside the finite numeric range.");
  return result;
}
