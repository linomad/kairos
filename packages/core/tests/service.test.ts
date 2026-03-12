import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { CryptoCoreService } from "../src/application/service";
import { FileCacheStore } from "../src/infrastructure/cache/fileCache";
import type { PriceAthProvider, MvrvProvider } from "../src/infrastructure/providers/types";

const createdDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "crypto-cli-test-"));
  createdDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    createdDirs.splice(0, createdDirs.length).map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    })
  );
});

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
      return [];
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
      return [];
    },
    async fetchSupplyProfitLossSeries() {
      return [
        {
          day: "2026-02-09",
          effectiveAt: "2026-02-09T00:00:00.000Z",
          supplyProfit: 9_100_000,
          supplyLoss: 10_900_000,
          source: "bgeometrics"
        },
        {
          day: "2026-03-10",
          effectiveAt: "2026-03-10T00:00:00.000Z",
          supplyProfit: 9_400_000,
          supplyLoss: 10_600_000,
          source: "bgeometrics"
        }
      ];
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

describe("CryptoCoreService", () => {
  it("fails analyze when price/ath are unavailable and no cache exists", async () => {
    const cacheDir = await makeTempDir();

    const failingPriceProvider: PriceAthProvider = {
      ...createPriceAthProvider(),
      async fetchPriceAth() {
        throw new Error("coingecko unavailable");
      }
    };

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: failingPriceProvider,
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await expect(service.analyze("BTC")).rejects.toThrow(/Price\/ATH/);
  });

  it("returns low confidence when MVRV and SMA200W are both unavailable", async () => {
    const cacheDir = await makeTempDir();

    const failingMvrvProvider: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchMvrv() {
        throw new Error("mvrv unavailable");
      }
    };

    const failingSmaProvider: PriceAthProvider = {
      ...createPriceAthProvider(),
      async fetchSma200w() {
        throw new Error("sma200w unavailable");
      }
    };

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: failingSmaProvider,
      mvrvProvider: failingMvrvProvider,
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    const result = await service.analyze("BTC");

    expect(result.confidence).toBe("low");
    expect(result.contradictingSignals.some((signal) => signal.message.includes("MVRV"))).toBe(true);
    expect(result.contradictingSignals.some((signal) => signal.message.includes("SMA200W"))).toBe(true);
  });

  it("falls back to cached price data when provider fails", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    const warmupService = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await warmupService.getMetrics("BTC");

    const failingPriceProvider: PriceAthProvider = {
      ...createPriceAthProvider(),
      async fetchPriceAth() {
        throw new Error("coingecko unavailable");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: failingPriceProvider,
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    const result = await service.getMetrics("BTC");

    expect(result.metrics.some((item) => item.metric === "PRICE" && item.fromCache)).toBe(true);
    expect(result.staleDataWarnings.some((warning) => warning.includes("cache"))).toBe(true);
  });

  it("uses fresh mvrv cache first without calling provider", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    const warmupService = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await warmupService.analyze("BTC");

    let called = 0;
    const shouldNotBeCalledProvider: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchMvrv() {
        called += 1;
        throw new Error("should not be called under cache-first");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: shouldNotBeCalledProvider,
      now: () => new Date("2026-03-11T00:30:00.000Z")
    });

    const result = await service.analyze("BTC");
    const mvrv = result.metrics.find((item) => item.metric === "MVRV");

    expect(called).toBe(0);
    expect(mvrv?.fromCache).toBe(true);
    expect(mvrv?.confidence).toBe("high");
  });

  it("applies cooldown after 429 to avoid repeated remote calls", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    let called = 0;
    const rateLimitedProvider: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchMvrv() {
        called += 1;
        throw new Error("HTTP 429 for https://bitcoin-data.com/v1/mvrv/1");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: rateLimitedProvider,
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await service.analyze("BTC");
    await service.analyze("BTC");

    expect(called).toBe(1);
  });

  it("marks provider checks as degraded while fetch cooldown is active", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    await cache.write("btc:bgeometrics:mvrv:state", {
      nextRetryAt: "2026-03-11T02:00:00.000Z",
      lastFailureReason: "HTTP 429"
    });
    await cache.write("btc:bgeometrics:supply:state", {
      nextRetryAt: "2026-03-11T02:00:00.000Z",
      lastFailureReason: "HTTP 429"
    });

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T01:00:00.000Z")
    });

    const result = await service.providersCheck();
    const mvrvCheck = result.checks.find((item) => item.metric === "MVRV");
    const supplyCheck = result.checks.find((item) => item.metric === "SUPPLYLOSS");

    expect(mvrvCheck?.status).toBe("degraded");
    expect(mvrvCheck?.message).toContain("cooldown");
    expect(supplyCheck?.status).toBe("degraded");
    expect(supplyCheck?.message).toContain("cooldown");
  });

  it("uses fresh SMA200W cache first without calling provider", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    const warmupService = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await warmupService.analyze("BTC");

    let called = 0;
    const shouldNotBeCalledProvider: PriceAthProvider = {
      ...createPriceAthProvider(),
      async fetchSma200w() {
        called += 1;
        throw new Error("should not be called under cache-first");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: shouldNotBeCalledProvider,
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T12:00:00.000Z")
    });

    const result = await service.analyze("BTC");
    const sma200w = result.metrics.find((item) => item.metric === "SMA200W");

    expect(called).toBe(0);
    expect(sma200w?.fromCache).toBe(true);
    expect(sma200w?.confidence).toBe("high");
  });

  it("falls back to cached SMA200W when provider fails and marks degraded confidence", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    const warmupService = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await warmupService.analyze("BTC");

    const failingSmaProvider: PriceAthProvider = {
      ...createPriceAthProvider(),
      async fetchSma200w() {
        throw new Error("sma200w unavailable");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: failingSmaProvider,
      mvrvProvider: createMvrvProvider(),
      now: () => new Date(Date.now() + 3 * 60 * 60 * 1000),
      freshness: {
        priceHours: 1000,
        athHours: 1000,
        mvrvCacheFirstHours: 24,
        mvrvHours: 72,
        mvrvMaxHours: 24 * 7,
        sma200wCacheFirstHours: 0.0001,
        sma200wHours: 48,
        supplyCacheFirstHours: 24,
        supplyHours: 72,
        supplyMaxHours: 24 * 7,
        supplyTrendWindowDays: 30
      }
    });

    const result = await service.analyze("BTC");
    const sma200w = result.metrics.find((item) => item.metric === "SMA200W");

    expect(sma200w?.fromCache).toBe(true);
    expect(result.staleDataWarnings.some((warning) => warning.includes("SMA200W"))).toBe(true);
    expect(result.confidence).toBe("medium");
  });

  it("includes supply-profit/loss metrics when third core is available", async () => {
    const cacheDir = await makeTempDir();

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    const result = await service.getMetrics("BTC");

    expect(result.metrics.some((item) => item.metric === "SUPPLYPROFIT")).toBe(true);
    expect(result.metrics.some((item) => item.metric === "SUPPLYLOSS")).toBe(true);
  });

  it("uses fresh supply cache first without calling provider", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    const warmupService = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await warmupService.analyze("BTC");

    let called = 0;
    const shouldNotBeCalledProvider: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchSupplyProfitLossSeries() {
        called += 1;
        throw new Error("should not be called under cache-first");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: shouldNotBeCalledProvider,
      now: () => new Date("2026-03-11T12:00:00.000Z")
    });

    const result = await service.analyze("BTC");
    const supplyLoss = result.metrics.find((item) => item.metric === "SUPPLYLOSS");

    expect(called).toBe(0);
    expect(supplyLoss?.fromCache).toBe(true);
    expect(supplyLoss?.confidence).toBe("high");
  });

  it("falls back to cached supply metrics when provider fails and marks degraded confidence", async () => {
    const cacheDir = await makeTempDir();
    const cache = new FileCacheStore(cacheDir);

    const warmupService = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: createMvrvProvider(),
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    await warmupService.analyze("BTC");

    const failingProvider: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchSupplyProfitLossSeries() {
        throw new Error("supply unavailable");
      }
    };

    const service = new CryptoCoreService({
      cache,
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: failingProvider,
      now: () => new Date(Date.now() + 3 * 60 * 60 * 1000),
      freshness: {
        priceHours: 1000,
        athHours: 1000,
        mvrvCacheFirstHours: 24,
        mvrvHours: 72,
        mvrvMaxHours: 24 * 7,
        sma200wCacheFirstHours: 24,
        sma200wHours: 48,
        supplyCacheFirstHours: 0.0001,
        supplyHours: 72,
        supplyMaxHours: 24 * 7,
        supplyTrendWindowDays: 30
      }
    });

    const result = await service.analyze("BTC");
    const supplyLoss = result.metrics.find((item) => item.metric === "SUPPLYLOSS");

    expect(supplyLoss?.fromCache).toBe(true);
    expect(result.staleDataWarnings.some((warning) => warning.includes("SUPPLYLOSS"))).toBe(true);
    expect(result.confidence).toBe("medium");
  });

  it("ignores trailing zero-sum supply rows and still produces supply core metrics", async () => {
    const cacheDir = await makeTempDir();

    const providerWithTrailingZero: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchSupplyProfitLossSeries() {
        return [
          {
            day: "2026-02-09",
            effectiveAt: "2026-02-09T00:00:00.000Z",
            supplyProfit: 9_100_000,
            supplyLoss: 10_900_000,
            source: "bgeometrics"
          },
          {
            day: "2026-03-10",
            effectiveAt: "2026-03-10T00:00:00.000Z",
            supplyProfit: 9_400_000,
            supplyLoss: 10_600_000,
            source: "bgeometrics"
          },
          {
            day: "2026-03-11",
            effectiveAt: "2026-03-11T00:00:00.000Z",
            supplyProfit: 0,
            supplyLoss: 0,
            source: "bgeometrics"
          }
        ];
      }
    };

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: providerWithTrailingZero,
      now: () => new Date("2026-03-12T01:00:00.000Z")
    });

    const result = await service.getMetrics("BTC");
    const supplyProfit = result.metrics.find((item) => item.metric === "SUPPLYPROFIT");
    const supplyLoss = result.metrics.find((item) => item.metric === "SUPPLYLOSS");

    expect(supplyProfit?.value).toBe(9_400_000);
    expect(supplyLoss?.value).toBe(10_600_000);
    expect(result.staleDataWarnings.some((warning) => warning.includes("SUPPLY unavailable"))).toBe(false);
  });
});
