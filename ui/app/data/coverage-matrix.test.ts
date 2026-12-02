import { describe, expect, it } from "vitest";
import { buildScenario } from "../core/scenario";
import { DEMO_MATRIX, lensScores, liveRow, matrixStats, rowScore } from "./coverage-matrix";

describe("coverage matrix", () => {
  it("demo matrix agrees with the scenario's Coverage Agent score", () => {
    const s = matrixStats(DEMO_MATRIX);
    expect(s.applicable).toBe(28);
    expect(s.points).toBe(20);
    expect(s.score).toBe(buildScenario().coverage.score);
    expect(s.gaps).toBe(6);
    expect(s.partial).toBe(4);
  });

  it("scores rows ignoring cells that do not apply", () => {
    const pricing = DEMO_MATRIX.rows.find((r) => r.name === "pricing-engine");
    expect(pricing && rowScore(pricing).score).toBe(25);
    const ingress = DEMO_MATRIX.rows.find((r) => r.name === "nginx-ingress");
    expect(ingress && rowScore(ingress).score).toBe(100);
  });

  it("derives lens coverage from the capability columns", () => {
    expect(lensScores(DEMO_MATRIX)).toEqual([
      { lens: "NOC", score: 80, applicable: 22 },
      { lens: "SOC", score: 50, applicable: 4 },
      { lens: "BOC", score: 25, applicable: 2 },
    ]);
  });

  it("live rows never invent a gap they cannot assess", () => {
    const svc = liveRow({ id: "SERVICE-1", type: "SERVICE", name: "checkout", rum: null, "frontend.type": null });
    expect(Object.values(svc.cells)).not.toContain("gap");
    expect(rowScore(svc).score).toBeUndefined();
    const fe = liveRow({ id: "FRONTEND-1", type: "FRONTEND", name: "web", rum: true, "frontend.type": "web" });
    expect(fe.cells.rum).toBe("active");
    expect(liveRow({ id: "FRONTEND-2", type: "FRONTEND", name: "web2", rum: false }).cells.rum).toBe("gap");
    expect(fe.tech).toBe("web · frontend");
  });
});
