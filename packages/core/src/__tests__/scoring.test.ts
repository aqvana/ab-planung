import { describe, it, expect } from "vitest";
import { ampelOf, computeScore, DEFAULT_WEIGHTS } from "../scoring";

describe("ampelOf", () => {
  it("returns GRUEN for >= 0.7", () => {
    expect(ampelOf(0.7)).toBe("GRUEN");
    expect(ampelOf(1.0)).toBe("GRUEN");
  });
  it("returns GELB between 0.5 and 0.7", () => {
    expect(ampelOf(0.5)).toBe("GELB");
    expect(ampelOf(0.69)).toBe("GELB");
  });
  it("returns ROT below 0.5", () => {
    expect(ampelOf(0.49)).toBe("ROT");
    expect(ampelOf(0)).toBe("ROT");
  });
});

describe("computeScore", () => {
  it("returns max score for perfect inputs", () => {
    const out = computeScore({
      routeScore: 1,
      letzteEinsätzeCount: 8,
      letzteEinsätzeMax: 8,
      auslastungIst: 0,
      maQualiRangMax: 3,
      benötigterRangMax: 3,
      ranglistenMax: 5,
      präferenz: "BEVORZUGT",
    });
    expect(out.gesamt).toBeCloseTo(1, 5);
    expect(out.ampel).toBe("GRUEN");
  });

  it("penalises missing qualification", () => {
    const out = computeScore({
      routeScore: 1,
      letzteEinsätzeCount: 0,
      auslastungIst: 0,
      maQualiRangMax: 1,
      benötigterRangMax: 3,
      ranglistenMax: 5,
      präferenz: "NEUTRAL",
    });
    expect(out.breakdown.qualiMatch).toBe(0);
  });

  it("penalises ABLEHNEND", () => {
    const out = computeScore({
      routeScore: 1,
      letzteEinsätzeCount: 0,
      auslastungIst: 0,
      maQualiRangMax: 3,
      benötigterRangMax: 3,
      ranglistenMax: 5,
      präferenz: "ABLEHNEND",
    });
    expect(out.breakdown.präferenz).toBe(0);
  });

  it("respects custom weights", () => {
    const out = computeScore(
      {
        routeScore: 0,
        letzteEinsätzeCount: 8,
        letzteEinsätzeMax: 8,
        auslastungIst: 0,
        maQualiRangMax: 3,
        benötigterRangMax: 3,
        ranglistenMax: 5,
        präferenz: "BEVORZUGT",
      },
      { ...DEFAULT_WEIGHTS, route: 0.0, kontinuität: 0.65 },
    );
    expect(out.gesamt).toBeGreaterThan(0.5);
  });
});
