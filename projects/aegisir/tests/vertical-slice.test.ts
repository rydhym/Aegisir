import { describe, expect, it } from "vitest";
import { correlateCredentialCompromise } from "../src/correlation.js";
import { evaluateEventSet } from "../src/evaluation.js";
import { normalizeAwsEvents } from "../src/ingestion.js";
import { generateCredentialCompromiseScenario } from "../src/simulator.js";

describe("AegisIR deterministic vertical slice", () => {
  it("generates identical scenarios from the same seed", () => {
    expect(generateCredentialCompromiseScenario(7)).toEqual(generateCredentialCompromiseScenario(7));
  });

  it("rejects invalid timestamps at the ingestion boundary", () => {
    const scenario = generateCredentialCompromiseScenario();
    const invalid = { ...scenario.events[0], timestamp: "yesterday" };
    expect(() => normalizeAwsEvents([invalid])).toThrow();
  });

  it("rejects duplicate event IDs", () => {
    const scenario = generateCredentialCompromiseScenario();
    expect(() => normalizeAwsEvents([scenario.events[0], scenario.events[0]])).toThrow("Duplicate event ID");
  });

  it("links only the four supporting events and preserves their order", () => {
    const scenario = generateCredentialCompromiseScenario();
    const analysis = correlateCredentialCompromise(normalizeAwsEvents(scenario.events));
    expect(analysis.incidentDetected).toBe(true);
    expect(analysis.relevantEventIds).toEqual(scenario.groundTruth.orderedEventIds);
    expect(analysis.claims.every((claim) => claim.eventIds.length > 0)).toBe(true);
  });

  it("scores a perfect event reconstruction", () => {
    const expected = ["a", "b", "c"];
    expect(evaluateEventSet(expected, expected)).toMatchObject({ precision: 1, recall: 1, f1: 1 });
  });

  it("handles an empty prediction without division errors", () => {
    expect(evaluateEventSet([], ["a"])).toMatchObject({ precision: 0, recall: 0, f1: 0 });
  });
});
