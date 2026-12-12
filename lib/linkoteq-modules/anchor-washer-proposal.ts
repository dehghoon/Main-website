export type AnchorWasherInputs = {
  rodYieldMpa: number;
  plateYieldMpa: number;
  rodDiameterMm: number;
  concreteFactor: number;
  steelFactor: number;
  concreteStrengthMpa: number;
  plateSideMm: number;
};

export const DEFAULT_ANCHOR_WASHER_INPUTS: AnchorWasherInputs = {
  rodYieldMpa: 379, plateYieldMpa: 300, rodDiameterMm: 25.4,
  concreteFactor: 0.65, steelFactor: 0.9, concreteStrengthMpa: 35, plateSideMm: 127,
};

// Reproduces the arithmetic of Sheet1; no verified code edition or design verdict.
export function calculateAnchorWasherProposal(input: AnchorWasherInputs) {
  if (Object.values(input).some(value => !Number.isFinite(value) || value <= 0)) {
    throw new Error("All seven inputs must be finite and greater than zero.");
  }
  const { rodYieldMpa, plateYieldMpa, rodDiameterMm, concreteFactor, steelFactor,
    concreteStrengthMpa, plateSideMm } = input;
  if (concreteFactor > 1 || steelFactor > 1) throw new Error("Factors must be no more than one.");
  const holeDiameterMm = rodDiameterMm + 2;
  if (plateSideMm <= holeDiameterMm) throw new Error("The plate side must exceed the hole diameter.");
  const holeAreaMm2 = Math.PI * (holeDiameterMm / 2) ** 2;
  const netAreaMm2 = plateSideMm ** 2 - holeAreaMm2;
  if (!Number.isFinite(netAreaMm2) || netAreaMm2 <= 0) throw new Error("The net plate area must be finite and positive.");
  const bearingMpa = 0.85 * concreteFactor * concreteStrengthMpa;
  const rodForceN = Math.PI * (rodDiameterMm / 2) ** 2 * steelFactor * rodYieldMpa;
  const requiredAreaMm2 = rodForceN / bearingMpa;
  const requiredSideMm = Math.sqrt(requiredAreaMm2 + holeAreaMm2);
  const pressureMpa = rodForceN / netAreaMm2;
  const lineLoadNPerMm = pressureMpa * plateSideMm;
  const momentNmm = 0.5 * lineLoadNPerMm * ((plateSideMm - holeDiameterMm) * 0.5) ** 2;
  const thicknessMm = Math.sqrt(momentNmm / (0.9 * plateYieldMpa * 0.25 * plateSideMm));
  const result = { holeDiameterMm, bearingMpa, rodForceN, requiredAreaMm2, requiredSideMm,
    pressureMpa, lineLoadNPerMm, momentNmm, thicknessMm, netAreaMm2 };
  if (Object.values(result).some(value => !Number.isFinite(value) || value <= 0)) {
    throw new Error("The calculation produced a non-positive or non-finite result.");
  }
  return result;
}
