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
});
