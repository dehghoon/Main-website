export type WindProposalInputs = {
  velocity: number;
  kz: number;
  kzt: number;
  kd: number;
  gustFactor: number;
  externalCoefficient: number;
  internalCoefficient: number;
  buildingWidth: number;
  buildingHeight: number;
};

export const DEFAULT_WIND_PROPOSAL_INPUTS: WindProposalInputs = {
  velocity: 45,
  kz: 0.85,
  kzt: 1,
  kd: 0.85,
  gustFactor: 0.85,
  externalCoefficient: 0.8,
  internalCoefficient: 0.18,
  buildingWidth: 24,
  buildingHeight: 8,
};

export function calculateWindProposal(input: WindProposalInputs) {
  const values = Object.values(input);
  if (values.some((value) => !Number.isFinite(value))) throw new Error("All inputs must be finite numbers.");
  if (input.velocity <= 0 || input.kz <= 0 || input.kzt <= 0 || input.kd <= 0 ||
      input.gustFactor <= 0 || input.buildingWidth <= 0 || input.buildingHeight <= 0) {
    throw new Error("Wind speed, factors and building dimensions must be greater than zero.");
  }

  const velocityPressureKpa = 0.613 * input.kz * input.kzt * input.kd * input.velocity ** 2 / 1000;
  const externalPressureKpa = velocityPressureKpa * input.gustFactor * input.externalCoefficient;
  const internalPressureKpa = velocityPressureKpa * input.internalCoefficient;
  const netPressureKpa = externalPressureKpa - internalPressureKpa;
  const projectedAreaM2 = input.buildingWidth * input.buildingHeight;
  const preliminaryForceKn = Math.abs(netPressureKpa) * projectedAreaM2;

  return {
    velocityPressureKpa,
    externalPressureKpa,
    internalPressureKpa,
    netPressureKpa,
    projectedAreaM2,
    preliminaryForceKn,
  };
}
