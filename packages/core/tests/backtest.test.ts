import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { CryptoCoreService } from "../src/application/service";
import { FileCacheStore } from "../src/infrastructure/cache/fileCache";
import type { MvrvProvider, PriceAthProvider } from "../src/infrastructure/providers/types";

const createdDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "crypto-cli-backtest-"));
  createdDirs.push(dir);
  return dir;
}

function dayAt(index: number): string {
  const date = new Date(Date.UTC(2020, 0, 1 + index));
  return date.toISOString().slice(0, 10);
}

function createPriceAthProvider(): PriceAthProvider {
  return {
    name: "coingecko",
    async fetchPriceAth() {
      return {
        price: { value: 70000, effectiveAt: "2026-03-11T00:00:00.000Z", source: "coingecko" },
        ath: { value: 120000, effectiveAt: "2026-03-11T00:00:00.000Z", source: "coingecko" }
      };
    },
    async fetchSma200w() {
      return {
        value: 68000,
        effectiveAt: "2026-03-11T00:00:00.000Z",
        source: "coingecko"
      };
    },
    async fetchDailyCloseSeries() {
      return Array.from({ length: 1700 }, (_, index) => ({
        day: dayAt(index),
        close: 10_000 + index * 10,
        effectiveAt: `${dayAt(index)}T00:00:00.000Z`,
        source: "coingecko"
      }));
    },
    async checkHealth() {
      return {
        provider: "coingecko",
        metric: "PRICE",
        status: "up",
        latencyMs: 10
      };
    }
  };
}

function createMvrvProvider(): MvrvProvider {
  return {
    name: "bgeometrics",
    async fetchMvrv() {
      return {
        value: 1.1,
        effectiveAt: "2026-03-10T00:00:00.000Z",
        source: "bgeometrics"
      };
    },
    async fetchMvrvSeries() {
      return Array.from({ length: 1700 }, (_, index) => ({
        day: dayAt(index),
        value: 0.95,
        effectiveAt: `${dayAt(index)}T00:00:00.000Z`,
        source: "bgeometrics"
      }));
    },
    async fetchSupplyProfitLossSeries() {
      return Array.from({ length: 1700 }, (_, index) => ({
        day: dayAt(index),
        effectiveAt: `${dayAt(index)}T00:00:00.000Z`,
        supplyProfit: 9_000_000 - index * 10,
        supplyLoss: 11_000_000 + index * 10,
        source: "bgeometrics"
      }));
    },
    async checkHealth() {
      return {
        provider: "bgeometrics",
        metric: "MVRV",
        status: "up",
        latencyMs: 10
      };
    },
    async checkSupplyHealth() {
      return {
        provider: "bgeometrics",
        metric: "SUPPLYLOSS",
        status: "up",
        latencyMs: 10
      };
    }
  };
}

afterEach(async () => {
  await Promise.all(
    createdDirs.splice(0, createdDirs.length).map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    })
  );
});

describe("runBacktest", () => {
  it("returns summary metrics and forward-return statistics", async () => {
    const cacheDir = await makeTempDir();

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    const result = await service.runBacktest("BTC", {
      from: "2020-01-01",
      to: "2024-08-31",
      profile: "v0.3"
    });

    expect(result.profile).toBe("v0.3");
    expect(result.totalDays).toBeGreaterThan(0);
    expect(result.fullCoreDays).toBeGreaterThan(0);
    expect(result.forwardReturns).toHaveLength(3);
    expect(result.forwardReturns.every((item) => item.samples > 0)).toBe(true);
    expect(result.maxDrawdownPct).toBeLessThanOrEqual(0);
    expect(
      Object.values(result.distributions.buyBias).reduce((sum, value) => sum + value, 0)
    ).toBe(result.evaluatedDays);
  });

  it("rejects invalid date ranges", async () => {
    const cacheDir = await makeTempDir();

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await expect(
      service.runBacktest("BTC", {
        from: "2024-01-01",
        to: "2023-12-31"
      })
    ).rejects.toThrow(/from/);
  });
});
