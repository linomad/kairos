import { describe, expect, it } from "vitest";

import type { MetricSnapshot } from "../src/domain/types";
import { getThresholdProfile } from "../src/domain/thresholdProfile";
import { evaluateDecision } from "../src/domain/decision";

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

describe("evaluateDecision", () => {
  it("returns conservative low-valuation observation when MVRV and SMA200W ratio are low", () => {
    const result = evaluateDecision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "PRICE", value: 30000 }),
        ath: metric({ metric: "ATH", value: 90000 }),
        drawdown: metric({ metric: "DRAWDOWN", value: -66.67 }),
        mvrv: metric({ metric: "MVRV", value: 0.98 }),
        sma200w: metric({ metric: "SMA200W", value: 36000 }),
        supplyProfit: metric({ metric: "SUPPLYPROFIT", value: 9_400_000 }),
        supplyLoss: metric({ metric: "SUPPLYLOSS", value: 10_600_000 })
      },
      supplyTrend: {
        lossShare: 0.5,
        delta30d: 0.002,
        windowDays: 30,
        latestDay: "2026-03-10"
      },
      staleDataWarnings: []
    });

    expect(result.marketPosition).toBe("低估观察区");
    expect(result.buyBias).toBe("可考虑小仓位试探");
    expect(result.holdBias).toBe("暂不建议卖出");
    expect(result.confidence).not.toBe("low");
    expect(
      result.supportingSignals.some(
        (signal) => signal.metric === "SUPPLYLOSS" && signal.message.includes("中性区间")
      )
    ).toBe(false);
  });

  it("upgrades to v0.3 strong semantics under strict triple-core resonance", () => {
    const result = evaluateDecision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "PRICE", value: 30000 }),
        ath: metric({ metric: "ATH", value: 90000 }),
        drawdown: metric({ metric: "DRAWDOWN", value: -66.67 }),
        mvrv: metric({ metric: "MVRV", value: 0.95 }),
        sma200w: metric({ metric: "SMA200W", value: 36000 }),
        supplyProfit: metric({ metric: "SUPPLYPROFIT", value: 9_400_000 }),
        supplyLoss: metric({ metric: "SUPPLYLOSS", value: 10_600_000 })
      },
      supplyTrend: {
        lossShare: 0.53,
        delta30d: 0.015,
        windowDays: 30,
        latestDay: "2026-03-10"
      },
      staleDataWarnings: []
    });

    expect(result.marketPosition).toBe("底部构建区");
    expect(result.buyBias).toBe("可考虑分批布局");
    expect(result.holdBias).toBe("暂不建议卖出");
    expect(result.confidence).toBe("high");
  });

  it("suppresses buy bias when supply core contradicts bottom narrative", () => {
    const result = evaluateDecision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "PRICE", value: 72000 }),
        ath: metric({ metric: "ATH", value: 125000 }),
        drawdown: metric({ metric: "DRAWDOWN", value: -42.4 }),
        mvrv: metric({ metric: "MVRV", value: 1.8 }),
        sma200w: metric({ metric: "SMA200W", value: 70000 }),
        supplyProfit: metric({ metric: "SUPPLYPROFIT", value: 12_000_000 }),
        supplyLoss: metric({ metric: "SUPPLYLOSS", value: 8_000_000 })
      },
      supplyTrend: {
        lossShare: 0.4,
        delta30d: -0.02,
        windowDays: 30,
        latestDay: "2026-03-10"
      },
      staleDataWarnings: []
    });

    expect(result.buyBias).toBe("不建议买入");
    expect(
      result.contradictingSignals.some(
        (signal) => signal.metric === "SUPPLYLOSS" && signal.message.includes("不支持")
      )
    ).toBe(true);
  });

  it("downgrades confidence to medium when one core metric is unavailable", () => {
    const result = evaluateDecision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "PRICE", value: 70000 }),
        ath: metric({ metric: "ATH", value: 125000 }),
        drawdown: metric({ metric: "DRAWDOWN", value: -44 }),
        sma200w: metric({ metric: "SMA200W", value: 68000 }),
        supplyProfit: metric({ metric: "SUPPLYPROFIT", value: 9_400_000 }),
        supplyLoss: metric({ metric: "SUPPLYLOSS", value: 10_600_000 })
      },
      supplyTrend: {
        lossShare: 0.53,
        delta30d: 0.015,
        windowDays: 30,
        latestDay: "2026-03-10"
      },
      staleDataWarnings: []
    });

    expect(result.confidence).toBe("medium");
    expect(result.contradictingSignals.some((signal) => signal.message.includes("MVRV"))).toBe(true);
  });

  it("downgrades confidence to low when both core metrics are unavailable", () => {
    const result = evaluateDecision({
      asset: "BTC",
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "PRICE", value: 70000 }),
        ath: metric({ metric: "ATH", value: 125000 }),
        drawdown: metric({ metric: "DRAWDOWN", value: -44 })
      },
      staleDataWarnings: []
    });

    expect(result.confidence).toBe("low");
    expect(result.contradictingSignals.some((signal) => signal.message.includes("MVRV"))).toBe(true);
    expect(result.contradictingSignals.some((signal) => signal.message.includes("SMA200W"))).toBe(true);
  });

  it("accepts injected threshold profile instead of hardcoded thresholds", () => {
    const input = {
      asset: "BTC" as const,
      timestamp: isoNow,
      metrics: {
        price: metric({ metric: "PRICE", value: 70000 }),
        ath: metric({ metric: "ATH", value: 125000 }),
        drawdown: metric({ metric: "DRAWDOWN", value: -44 }),
        mvrv: metric({ metric: "MVRV", value: 1.85 }),
        sma200w: metric({ metric: "SMA200W", value: 56000 }),
        supplyProfit: metric({ metric: "SUPPLYPROFIT", value: 12_000_000 }),
        supplyLoss: metric({ metric: "SUPPLYLOSS", value: 8_000_000 })
      },
      supplyTrend: {
        lossShare: 0.5,
        delta30d: 0,
        windowDays: 30,
        latestDay: "2026-03-10"
      },
      staleDataWarnings: []
    };

    const defaultResult = evaluateDecision(input);

    const customProfile = {
      ...getThresholdProfile("v0.3"),
      decision: {
        ...getThresholdProfile("v0.3").decision,
        mvrv: {
          ...getThresholdProfile("v0.3").decision.mvrv,
          heat: 1.8
        }
      }
    };
    const customResult = evaluateDecision(input, { thresholds: customProfile });

    expect(defaultResult.buyBias).toBe("可以开始观察");
    expect(customResult.buyBias).toBe("不建议买入");
  });
});
