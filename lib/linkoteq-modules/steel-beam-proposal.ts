export type SteelBeamProposalInputs = {
  spanM: number;
  factoredUdlKnPerM: number;
  serviceUdlKnPerM: number;
  fyMpa: number;
  resistanceFactor: number;
  plasticSectionModulusCm3: number;
  momentOfInertiaCm4: number;
  elasticModulusMpa: number;
  deflectionLimitRatio: number;
};

export const DEFAULT_STEEL_BEAM_PROPOSAL_INPUTS: SteelBeamProposalInputs = {
  spanM: 6,
  factoredUdlKnPerM: 20,
  serviceUdlKnPerM: 12,
  fyMpa: 350,
  resistanceFactor: 0.9,
  plasticSectionModulusCm3: 1000,
  momentOfInertiaCm4: 20000,
  elasticModulusMpa: 200000,
  deflectionLimitRatio: 360,
};

export function calculateSteelBeamProposal(input: SteelBeamProposalInputs) {
  if (Object.values(input).some((value) => !Number.isFinite(value))) throw new Error("All inputs must be finite numbers.");
  if (Object.values(input).some((value) => value <= 0)) throw new Error("All beam inputs must be greater than zero.");

  const maximumMomentKnm = input.factoredUdlKnPerM * input.spanM ** 2 / 8;
  const maximumShearKn = input.factoredUdlKnPerM * input.spanM / 2;
  const previewMomentResistanceKnm = input.resistanceFactor * input.fyMpa * input.plasticSectionModulusCm3 / 1000;
  const strengthUtilization = maximumMomentKnm / previewMomentResistanceKnm;

  const spanMm = input.spanM * 1000;
  const inertiaMm4 = input.momentOfInertiaCm4 * 10000;
  const immediateDeflectionMm = 5 * input.serviceUdlKnPerM * spanMm ** 4 /
    (384 * input.elasticModulusMpa * inertiaMm4);
  const deflectionLimitMm = spanMm / input.deflectionLimitRatio;
  const deflectionUtilization = immediateDeflectionMm / deflectionLimitMm;

  return {
    maximumMomentKnm,
    maximumShearKn,
    previewMomentResistanceKnm,
    strengthUtilization,
    immediateDeflectionMm,
    deflectionLimitMm,
    deflectionUtilization,
    preliminaryStatus: strengthUtilization <= 1 && deflectionUtilization <= 1 ? "PASS" : "REVIEW",
  } as const;
}
