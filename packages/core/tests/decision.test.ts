import { describe, expect, it } from "vitest";

import type { MetricSnapshot } from "../src/domain/types";
import { evaluateV01Decision } from "../src/domain/decision";

const isoNow = "2026-03-11T00:00:00.000Z";

function metric(input: Partial<MetricSnapshot> & Pick<MetricSnapshot, "metric" | "value">): MetricSnapshot {
  return {
    metric: input.metric,
    asset: "BTC",
    value: input.value,
    source: input.source ?? "test",
    fetchedAt: input.fetchedAt ?? isoNow,
    effectiveAt: input.effectiveAt ?? isoNow,
    freshnessHours: input.freshnessHours ?? 0,
    stale: input.stale ?? false,
    confidence: input.confidence ?? "high",
    fromCache: input.fromCache ?? false
  };
}

describe("evaluateV01Decision", () => {
  it("returns conservative low-valuation observation when mvrv is low and drawdown is deep", () => {
    const result = evaluateV01Decision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "price", value: 30000 }),
        ath: metric({ metric: "ath", value: 90000 }),
        drawdown: metric({ metric: "drawdown", value: -66.67 }),
        mvrv: metric({ metric: "mvrv", value: 0.98 })
      },
      staleDataWarnings: []
    });

    expect(result.marketPosition).toBe("低估观察区");
    expect(result.buyBias).toBe("可考虑小仓位试探");
    expect(result.holdBias).toBe("暂不建议卖出");
    expect(result.confidence).not.toBe("low");
  });

  it("downgrades confidence when mvrv is unavailable", () => {
    const result = evaluateV01Decision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "price", value: 70000 }),
        ath: metric({ metric: "ath", value: 125000 }),
        drawdown: metric({ metric: "drawdown", value: -44 })
      },
      staleDataWarnings: []
    });

    expect(result.confidence).toBe("low");
    expect(result.contradictingSignals.some((signal) => signal.message.includes("MVRV"))).toBe(true);
  });
});
