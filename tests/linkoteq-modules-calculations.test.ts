import assert from "node:assert/strict";
import test from "node:test";
import { calculateWindProposal, DEFAULT_WIND_PROPOSAL_INPUTS } from "../lib/linkoteq-modules/wind-proposal.ts";
import { calculateSnowProposal, DEFAULT_SNOW_PROPOSAL_INPUTS } from "../lib/linkoteq-modules/snow-proposal.ts";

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
