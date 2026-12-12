export type SnowProposalInputs = {
  groundSnowKpa: number;
  rainLoadKpa: number;
  importanceFactor: number;
  basicFactor: number;
  windExposureFactor: number;
  slopeFactor: number;
  accumulationFactor: number;
  tributaryWidthM: number;
};

export const DEFAULT_SNOW_PROPOSAL_INPUTS: SnowProposalInputs = {
  groundSnowKpa: 2.4,
  rainLoadKpa: 0.4,
  importanceFactor: 1,
  basicFactor: 0.8,
  windExposureFactor: 1,
  slopeFactor: 1,
  accumulationFactor: 1,
  tributaryWidthM: 3,
};

export function calculateSnowProposal(input: SnowProposalInputs) {
  if (Object.values(input).some((value) => !Number.isFinite(value))) throw new Error("All inputs must be finite numbers.");
  if (input.groundSnowKpa < 0 || input.rainLoadKpa < 0) throw new Error("Climate loads cannot be negative.");
  if (input.importanceFactor <= 0 || input.basicFactor <= 0 || input.windExposureFactor <= 0 ||
      input.slopeFactor <= 0 || input.accumulationFactor <= 0 || input.tributaryWidthM <= 0) {
    throw new Error("Factors and tributary width must be greater than zero.");
  }

  const balancedSnowComponentKpa = input.groundSnowKpa * input.basicFactor *
    input.windExposureFactor * input.slopeFactor;
  const accumulatedSnowComponentKpa = balancedSnowComponentKpa * input.accumulationFactor;
  const specifiedRoofLoadKpa = input.importanceFactor * (accumulatedSnowComponentKpa + input.rainLoadKpa);
  const preliminaryLineLoadKnPerM = specifiedRoofLoadKpa * input.tributaryWidthM;

  return {
    balancedSnowComponentKpa,
    accumulatedSnowComponentKpa,
    specifiedRoofLoadKpa,
    preliminaryLineLoadKnPerM,
  };
}
