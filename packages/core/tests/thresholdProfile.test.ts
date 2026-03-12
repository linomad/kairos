import { describe, expect, it } from "vitest";

import { getThresholdProfile, parseThresholdProfile } from "../src/domain/thresholdProfile";

describe("threshold profiles", () => {
  it("loads built-in v0.3 profile", () => {
    const profile = getThresholdProfile("v0.3");

    expect(profile.id).toBe("v0.3");
    expect(profile.decision.mvrv.heat).toBe(2);
    expect(profile.decision.supply.supportLossShare).toBe(0.52);
  });

  it("rejects invalid profile shape", () => {
    expect(() =>
      parseThresholdProfile({
        id: "v0.3",
        decision: {
          mvrv: {
            lowValuation: "invalid"
          }
        }
      })
    ).toThrow();
  });
});
