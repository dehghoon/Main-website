export type RcBeamProposalInputs = {
  spanM: number;
  factoredUdlKnPerM: number;
  widthMm: number;
  overallDepthMm: number;
  coverMm: number;
  stirrupDiameterMm: number;
  barDiameterMm: number;
  barCount: number;
  concreteStrengthMpa: number;
  steelYieldMpa: number;
  stressBlockFactor: number;
  flexureResistanceFactor: number;
  shearResistanceFactor: number;
};

export const DEFAULT_RC_BEAM_PROPOSAL_INPUTS: RcBeamProposalInputs = {
  spanM: 6,
  factoredUdlKnPerM: 20,
  widthMm: 300,
  overallDepthMm: 500,
  coverMm: 40,
  stirrupDiameterMm: 11.3,
  barDiameterMm: 25.2,
  barCount: 3,
  concreteStrengthMpa: 30,
  steelYieldMpa: 400,
  stressBlockFactor: 0.85,
  flexureResistanceFactor: 0.9,
  shearResistanceFactor: 0.75,
};

export function calculateRcBeamProposal(input: RcBeamProposalInputs) {
  if (Object.values(input).some((value) => !Number.isFinite(value))) throw new Error("All inputs must be finite numbers.");
  if (Object.values(input).some((value) => value <= 0)) throw new Error("All concrete beam inputs must be greater than zero.");
  if (!Number.isInteger(input.barCount)) throw new Error("Bar count must be a whole number.");

  const effectiveDepthMm = input.overallDepthMm - input.coverMm - input.stirrupDiameterMm - input.barDiameterMm / 2;
  if (effectiveDepthMm <= 0) throw new Error("Cover and reinforcement do not fit within the section depth.");
  const steelAreaMm2 = input.barCount * Math.PI * input.barDiameterMm ** 2 / 4;
  const compressionBlockDepthMm = steelAreaMm2 * input.steelYieldMpa /
    (input.stressBlockFactor * input.concreteStrengthMpa * input.widthMm);
  if (compressionBlockDepthMm >= 2 * effectiveDepthMm) throw new Error("The preview compression block exceeds the permitted calculation geometry.");

  const maximumMomentKnm = input.factoredUdlKnPerM * input.spanM ** 2 / 8;
  const maximumShearKn = input.factoredUdlKnPerM * input.spanM / 2;
  const nominalMomentKnm = steelAreaMm2 * input.steelYieldMpa *
    (effectiveDepthMm - compressionBlockDepthMm / 2) / 1_000_000;
  const previewMomentResistanceKnm = input.flexureResistanceFactor * nominalMomentKnm;
  const previewConcreteShearResistanceKn = input.shearResistanceFactor * 0.17 *
    Math.sqrt(input.concreteStrengthMpa) * input.widthMm * effectiveDepthMm / 1000;
  const flexureUtilization = maximumMomentKnm / previewMomentResistanceKnm;
  const shearUtilization = maximumShearKn / previewConcreteShearResistanceKn;

  return {
    effectiveDepthMm,
    steelAreaMm2,
    compressionBlockDepthMm,
    maximumMomentKnm,
    maximumShearKn,
    previewMomentResistanceKnm,
    previewConcreteShearResistanceKn,
    flexureUtilization,
    shearUtilization,
    preliminaryStatus: flexureUtilization <= 1 && shearUtilization <= 1 ? "PASS" : "REVIEW",
  } as const;
}
