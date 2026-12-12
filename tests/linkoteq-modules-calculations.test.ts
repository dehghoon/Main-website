import assert from "node:assert/strict";
import test from "node:test";
import { calculateWindProposal, DEFAULT_WIND_PROPOSAL_INPUTS } from "../lib/linkoteq-modules/wind-proposal.ts";
import { calculateSnowProposal, DEFAULT_SNOW_PROPOSAL_INPUTS } from "../lib/linkoteq-modules/snow-proposal.ts";
import { calculateSteelBeamProposal, DEFAULT_STEEL_BEAM_PROPOSAL_INPUTS } from "../lib/linkoteq-modules/steel-beam-proposal.ts";
import { calculateRcBeamProposal, DEFAULT_RC_BEAM_PROPOSAL_INPUTS } from "../lib/linkoteq-modules/rc-beam-proposal.ts";

test("wind proposal produces a transparent pressure and force example", () => {
  const result = calculateWindProposal(DEFAULT_WIND_PROPOSAL_INPUTS);
  assert.ok(Math.abs(result.velocityPressureKpa - 0.897) < 0.001);
  assert.ok(Math.abs(result.netPressureKpa - 0.448) < 0.001);
  assert.ok(Math.abs(result.preliminaryForceKn - 86.1) < 0.2);
});

test("wind proposal rejects non-positive physical inputs", () => {
  assert.throws(() => calculateWindProposal({ ...DEFAULT_WIND_PROPOSAL_INPUTS, velocity: 0 }), /greater than zero/);
});

test("snow proposal reproduces the published 2.32 kPa uniform example", () => {
  const result = calculateSnowProposal(DEFAULT_SNOW_PROPOSAL_INPUTS);
  assert.ok(Math.abs(result.specifiedRoofLoadKpa - 2.32) < 1e-9);
  assert.ok(Math.abs(result.preliminaryLineLoadKnPerM - 6.96) < 1e-9);
});

test("snow proposal rejects invalid factors", () => {
  assert.throws(() => calculateSnowProposal({ ...DEFAULT_SNOW_PROPOSAL_INPUTS, basicFactor: 0 }), /greater than zero/);
});

test("steel beam proposal separates strength and serviceability", () => {
  const result = calculateSteelBeamProposal(DEFAULT_STEEL_BEAM_PROPOSAL_INPUTS);
  assert.equal(result.maximumMomentKnm, 90);
  assert.equal(result.maximumShearKn, 60);
  assert.equal(result.previewMomentResistanceKnm, 315);
  assert.ok(Math.abs(result.immediateDeflectionMm - 5.0625) < 1e-9);
  assert.equal(result.preliminaryStatus, "PASS");
});

test("steel beam proposal flags an overloaded section", () => {
  const result = calculateSteelBeamProposal({ ...DEFAULT_STEEL_BEAM_PROPOSAL_INPUTS, plasticSectionModulusCm3: 100 });
  assert.equal(result.preliminaryStatus, "REVIEW");
});

test("RC beam proposal reports separate flexure and shear ratios", () => {
  const result = calculateRcBeamProposal(DEFAULT_RC_BEAM_PROPOSAL_INPUTS);
  assert.ok(Math.abs(result.maximumMomentKnm - 90) < 1e-9);
  assert.ok(Math.abs(result.maximumShearKn - 60) < 1e-9);
  assert.ok(result.flexureUtilization > 0 && result.flexureUtilization < 1);
  assert.ok(result.shearUtilization > 0 && result.shearUtilization < 1);
  assert.equal(result.preliminaryStatus, "PASS");
});

test("RC beam proposal rejects reinforcement outside the section", () => {
  assert.throws(() => calculateRcBeamProposal({ ...DEFAULT_RC_BEAM_PROPOSAL_INPUTS, coverMm: 490 }), /do not fit/);
});

import { calculateFilletWeldProposal, DEFAULT_FILLET_WELD_INPUTS } from "../lib/linkoteq-modules/fillet-weld-proposal.ts";

test("fillet weld source cached example matches all six calculated cells", () => {
  const result = calculateFilletWeldProposal(DEFAULT_FILLET_WELD_INPUTS);
  assert.equal(result.sine, 0);
  assert.ok(Math.abs(result.throatMm - 14.142135623730949) < 1e-10);
  assert.ok(Math.abs(result.weldNPerMm - 3491.6225748210536) < 1e-8);
  assert.ok(Math.abs(result.baseNPerMm - 4040.1000000000008) < 1e-8);
  assert.ok(Math.abs(result.weldKn - 443.43606700227383) < 1e-8);
  assert.ok(Math.abs(result.baseKn - 513.09270000000015) < 1e-8);
  assert.equal(result.lowerPreviewKn, result.weldKn);
});

test("fillet weld transverse angle increases weld only, and doubling length doubles both totals", () => {
  const initial = calculateFilletWeldProposal(DEFAULT_FILLET_WELD_INPUTS);
  const transverse = calculateFilletWeldProposal({ ...DEFAULT_FILLET_WELD_INPUTS, angleDeg: 90 });
  assert.ok(Math.abs(transverse.weldKn - initial.weldKn * 1.5) < 1e-8);
  assert.equal(transverse.baseKn, initial.baseKn);
  assert.equal(transverse.lowerPreviewKn, transverse.baseKn);
  const double = calculateFilletWeldProposal({ ...DEFAULT_FILLET_WELD_INPUTS, lengthMm: 254 });
  assert.equal(double.weldKn, 2 * initial.weldKn);
  assert.equal(double.baseKn, 2 * initial.baseKn);
});

test("fillet weld rejects invalid numbers, geometry, angles and factors", () => {
  for (const patch of [{ lengthMm: 0 }, { legMm: -1 }, { angleDeg: -1 }, { angleDeg: 91 },
    { resistanceFactor: 0 }, { resistanceFactor: 1.01 }, { orientationFactor: NaN },
    { electrodeUltimateMpa: Infinity }, { lengthMm: Number.MAX_VALUE }]) {
    assert.throws(() => calculateFilletWeldProposal({ ...DEFAULT_FILLET_WELD_INPUTS, ...patch }));
  }
});

import { calculateAnchorWasherProposal, DEFAULT_ANCHOR_WASHER_INPUTS } from "../lib/linkoteq-modules/anchor-washer-proposal.ts";

test("anchor washer matches nine cached source outputs", () => {
  const result = calculateAnchorWasherProposal(DEFAULT_ANCHOR_WASHER_INPUTS);
  const expected = { holeDiameterMm: 27.4, bearingMpa: 19.3375, rodForceN: 172837.92112015648,
    requiredAreaMm2: 8937.9661859163025, requiredSideMm: 97.60948576377487,
    pressureMpa: 11.122593374127279, lineLoadNPerMm: 1412.5693585141644,
    momentNmm: 1751614.2559447337, thicknessMm: 14.294385448313875 };
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(Math.abs(result[key as keyof typeof result] - value) < Math.max(1e-10, Math.abs(value) * 1e-12), key);
  }
});

test("anchor washer at calculated side has pressure equal to worksheet bearing value", () => {
  const initial = calculateAnchorWasherProposal(DEFAULT_ANCHOR_WASHER_INPUTS);
  const result = calculateAnchorWasherProposal({ ...DEFAULT_ANCHOR_WASHER_INPUTS, plateSideMm: initial.requiredSideMm });
  assert.ok(Math.abs(result.pressureMpa - result.bearingMpa) < 1e-10);
});

test("anchor washer doubling plate yield changes thickness by inverse square root", () => {
  const initial = calculateAnchorWasherProposal(DEFAULT_ANCHOR_WASHER_INPUTS);
  const result = calculateAnchorWasherProposal({ ...DEFAULT_ANCHOR_WASHER_INPUTS, plateYieldMpa: 600 });
  assert.ok(Math.abs(result.thicknessMm - initial.thicknessMm / Math.sqrt(2)) < 1e-10);
  assert.equal(result.requiredSideMm, initial.requiredSideMm);
});

test("anchor washer rejects invalid and degenerate geometry", () => {
  for (const patch of [{ plateSideMm: 27.4 }, { plateSideMm: 20 }, { concreteStrengthMpa: 0 },
    { rodDiameterMm: -1 }, { steelFactor: 1.1 }, { concreteFactor: NaN },
    { rodYieldMpa: Infinity }, { rodDiameterMm: Number.MAX_VALUE }]) {
    assert.throws(() => calculateAnchorWasherProposal({ ...DEFAULT_ANCHOR_WASHER_INPUTS, ...patch }));
  }
});
