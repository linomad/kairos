import { describe, expect, it } from "vitest";

import { runCli, type CliServices } from "../src/index";

function createServices(): CliServices {
  return {
    analyze: async () => ({
      asset: "BTC",
      timestamp: "2026-03-11T00:00:00.000Z",
      marketPosition: "中性区",
      buyBias: "可以开始观察",
      holdBias: "继续持有",
      confidence: "medium",
      summary: "test",
      supportingSignals: [],
      contradictingSignals: [],
      staleDataWarnings: [],
      metrics: []
    }),
    getMetrics: async () => ({
      asset: "BTC",
      timestamp: "2026-03-11T00:00:00.000Z",
      metrics: [],
      staleDataWarnings: []
    }),
    getMetric: async (_asset, metricName) => ({
      asset: "BTC",
      timestamp: "2026-03-11T00:00:00.000Z",
      metric: {
        metric: metricName,
        asset: "BTC",
        value: 1.1,
        source: "test",
        fetchedAt: "2026-03-11T00:00:00.000Z",
        effectiveAt: "2026-03-10T00:00:00.000Z",
        freshnessHours: 24,
        stale: false,
        confidence: "high",
        fromCache: false
      },
      staleDataWarnings: []
    }),
    providersCheck: async () => ({
      timestamp: "2026-03-11T00:00:00.000Z",
      checks: [
        {
          provider: "coingecko",
          metric: "PRICE",
          status: "up",
          latencyMs: 10
        }
      ]
    }),
    runBacktest: async () => ({
      asset: "BTC",
      profile: "v0.3",
      generatedAt: "2026-03-11T00:00:00.000Z",
      from: "2020-01-01",
      to: "2020-12-31",
      totalDays: 366,
      evaluatedDays: 366,
      fullCoreDays: 300,
      coverageRatio: 0.82,
      missingCoreDays: 66,
      warnings: [],
      distributions: {
        marketPosition: {
          高位区: 10,
          中性区: 200,
          中性偏低区: 80,
          低估观察区: 40,
          底部构建区: 36
        },
        buyBias: {
          不建议买入: 20,
          可以开始观察: 210,
          可考虑小仓位试探: 90,
          可考虑分批布局: 46
        },
        holdBias: {
          继续持有: 220,
          谨慎持有: 40,
          暂不建议卖出: 106
        },
        confidence: {
          high: 240,
          medium: 100,
          low: 26
        }
      },
      forwardReturns: [
        {
          windowDays: 30,
          samples: 300,
          avgReturnPct: 3.2,
          medianReturnPct: 2.1,
          positiveRate: 0.62,
          minReturnPct: -12.5,
          maxReturnPct: 18.9
        },
        {
          windowDays: 90,
          samples: 260,
          avgReturnPct: 8.2,
          medianReturnPct: 7.1,
          positiveRate: 0.68,
          minReturnPct: -22.5,
          maxReturnPct: 34.9
        },
        {
          windowDays: 180,
          samples: 180,
          avgReturnPct: 16.4,
          medianReturnPct: 14.3,
          positiveRate: 0.72,
          minReturnPct: -31.5,
          maxReturnPct: 58.9
        }
      ],
      maxDrawdownPct: -54.2
    })
  };
}

describe("runCli", () => {
  it("prints analyze result as JSON", async () => {
    const out: string[] = [];
    const err: string[] = [];

    const code = await runCli(
      ["analyze", "--asset", "BTC", "--json"],
      {
        stdout: (line) => out.push(line),
        stderr: (line) => err.push(line)
      },
      createServices()
    );

    expect(code).toBe(0);
    expect(err).toHaveLength(0);

    const payload = JSON.parse(out.join("\n"));
    expect(payload.asset).toBe("BTC");
  });

  it("runs providers check command", async () => {
    const out: string[] = [];

    const code = await runCli(
      ["providers", "check"],
      {
        stdout: (line) => out.push(line),
        stderr: () => undefined
      },
      createServices()
    );

    expect(code).toBe(0);
    expect(out.join("\n")).toContain("coingecko");
  });

  it("normalizes metric aliases into canonical uppercase names", async () => {
    const requested: string[] = [];
    const io = {
      stdout: () => undefined,
      stderr: () => undefined
    };

    const services: CliServices = {
      ...createServices(),
      getMetric: async (_asset, metricName) => {
        requested.push(metricName);

        return {
          asset: "BTC",
          timestamp: "2026-03-11T00:00:00.000Z",
          metric: {
            metric: metricName,
            asset: "BTC",
            value: 1,
            source: "test",
            fetchedAt: "2026-03-11T00:00:00.000Z",
            effectiveAt: "2026-03-11T00:00:00.000Z",
            freshnessHours: 0,
            stale: false,
            confidence: "high",
            fromCache: false
          },
          staleDataWarnings: []
        };
      }
    };

    await runCli(["metric", "mvrv", "--json"], io, services);
    await runCli(["metric", "sma200w", "--json"], io, services);
    await runCli(["metric", "ma200w", "--json"], io, services);
    await runCli(["metric", "200wma", "--json"], io, services);
    await runCli(["metric", "supplyprofit", "--json"], io, services);
    await runCli(["metric", "supply-profit", "--json"], io, services);
    await runCli(["metric", "supply-in-profit", "--json"], io, services);
    await runCli(["metric", "sip", "--json"], io, services);
    await runCli(["metric", "supplyloss", "--json"], io, services);
    await runCli(["metric", "supply-loss", "--json"], io, services);
    await runCli(["metric", "supply-in-loss", "--json"], io, services);
    await runCli(["metric", "sil", "--json"], io, services);

    expect(requested).toEqual([
      "MVRV",
      "SMA200W",
      "SMA200W",
      "SMA200W",
      "SUPPLYPROFIT",
      "SUPPLYPROFIT",
      "SUPPLYPROFIT",
      "SUPPLYPROFIT",
      "SUPPLYLOSS",
      "SUPPLYLOSS",
      "SUPPLYLOSS",
      "SUPPLYLOSS"
    ]);
  });

  it("returns non-zero exit code for command errors", async () => {
    const code = await runCli(
      ["metric", "unknown"],
      {
        stdout: () => undefined,
        stderr: () => undefined
      },
      createServices()
    );

    expect(code).not.toBe(0);
  });

  it("runs backtest command and renders JSON output", async () => {
    const out: string[] = [];
    const err: string[] = [];

    const code = await runCli(
      [
        "backtest",
        "--asset",
        "BTC",
        "--from",
        "2020-01-01",
        "--to",
        "2020-12-31",
        "--profile",
        "v0.3",
        "--json"
      ],
      {
        stdout: (line) => out.push(line),
        stderr: (line) => err.push(line)
      },
      createServices()
    );

    expect(code).toBe(0);
    expect(err).toHaveLength(0);

    const payload = JSON.parse(out.join("\n"));
    expect(payload.asset).toBe("BTC");
    expect(payload.profile).toBe("v0.3");
    expect(payload.forwardReturns).toHaveLength(3);
  });

  it("returns non-zero for invalid backtest range", async () => {
    const code = await runCli(
      [
        "backtest",
        "--asset",
        "BTC",
        "--from",
        "2020-01-02",
        "--to",
        "2020-01-01"
      ],
      {
        stdout: () => undefined,
        stderr: () => undefined
      },
      createServices()
    );

    expect(code).toBe(1);
  });
});
