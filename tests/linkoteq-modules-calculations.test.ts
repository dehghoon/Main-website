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
