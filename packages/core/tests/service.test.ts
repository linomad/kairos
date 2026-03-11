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
    async checkHealth() {
      return {
        provider: "coingecko",
        metric: "price",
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
        metric: "mvrv",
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

  it("returns low confidence when mvrv is unavailable", async () => {
    const cacheDir = await makeTempDir();

    const failingMvrvProvider: MvrvProvider = {
      ...createMvrvProvider(),
      async fetchMvrv() {
        throw new Error("mvrv unavailable");
      }
    };

    const service = new CryptoCoreService({
      cache: new FileCacheStore(cacheDir),
      priceAthProvider: createPriceAthProvider(),
      mvrvProvider: failingMvrvProvider,
      now: () => new Date("2026-03-11T00:00:00.000Z")
    });

    const result = await service.analyze("BTC");

    expect(result.confidence).toBe("low");
    expect(result.contradictingSignals.some((signal) => signal.message.includes("MVRV"))).toBe(true);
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

    expect(result.metrics.some((item) => item.metric === "price" && item.fromCache)).toBe(true);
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
    const mvrv = result.metrics.find((item) => item.metric === "mvrv");

    expect(called).toBe(0);
    expect(result.confidence).toBe("high");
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
});
