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
    async checkHealth() {
      return {
        provider: "bgeometrics",
        metric: "MVRV",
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
      now: () => new Date("2026-03-12T01:00:00.000Z"),
      freshness: {
        priceHours: 1000,
        athHours: 1000,
        mvrvCacheFirstHours: 24,
        mvrvHours: 72,
        mvrvMaxHours: 24 * 7,
        sma200wCacheFirstHours: 0.0001,
        sma200wHours: 48
      }
    });

    const result = await service.analyze("BTC");
    const sma200w = result.metrics.find((item) => item.metric === "SMA200W");

    expect(sma200w?.fromCache).toBe(true);
    expect(result.staleDataWarnings.some((warning) => warning.includes("SMA200W"))).toBe(true);
    expect(result.confidence).toBe("medium");
  });
});
