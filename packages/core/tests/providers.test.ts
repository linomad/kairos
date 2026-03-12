import { describe, expect, it } from "vitest";

import { BGeometricsMvrvProvider } from "../src/infrastructure/providers/bgeometricsProvider";
import { CoinGeckoPriceAthProvider } from "../src/infrastructure/providers/coingeckoProvider";

const mockHttpClient = {
  async getJson<T>(url: string): Promise<T> {
    if (url.includes("market_chart")) {
      return {
        prices: Array.from({ length: 1400 }, (_, index) => {
          const ts = Date.UTC(2026, 0, 1 + index);
          return [ts, 10000 + index];
        })
      } as T;
    }

    if (url.includes("coingecko")) {
      return {
        market_data: {
          current_price: { usd: 70300 },
          ath: { usd: 126080 },
          ath_date: { usd: "2025-10-06T18:57:42.558Z" }
        },
        last_updated: "2026-03-11T15:22:45.561Z"
      } as T;
    }

    return {
      d: "2026-03-10",
      unixTs: "1773100800",
      mvrv: "1.2961"
    } as T;
  }
};

describe("providers mapping", () => {
  it("maps CoinGecko payload to price and ath", async () => {
    const provider = new CoinGeckoPriceAthProvider({
      httpClient: mockHttpClient,
      baseUrl: "https://api.coingecko.com/api/v3"
    });

    const result = await provider.fetchPriceAth("BTC");

    expect(result.price.value).toBe(70300);
    expect(result.ath.value).toBe(126080);
    expect(result.price.effectiveAt).toBe("2026-03-11T15:22:45.561Z");
    expect(result.ath.effectiveAt).toBe("2026-03-11T15:22:45.561Z");
  });

  it("maps BGeometrics payload to mvrv", async () => {
    const provider = new BGeometricsMvrvProvider({
      httpClient: mockHttpClient,
      baseUrl: "https://bitcoin-data.com"
    });

    const result = await provider.fetchMvrv("BTC");

    expect(result.value).toBeCloseTo(1.2961);
    expect(result.effectiveAt).toBe("2026-03-10T00:00:00.000Z");
  });

  it("maps BGeometrics range payload to mvrv series", async () => {
    const provider = new BGeometricsMvrvProvider({
      httpClient: {
        async getJson<T>() {
          return [
            { d: "2026-03-08", unixTs: 1772928000, mvrv: "1.12" },
            { d: "2026-03-09", unixTs: 1773014400, mvrv: "1.09" }
          ] as T;
        }
      },
      baseUrl: "https://bitcoin-data.com"
    });

    const result = await provider.fetchMvrvSeries("BTC", {
      startDay: "2026-03-08",
      endDay: "2026-03-09"
    });

    expect(result).toEqual([
      {
        day: "2026-03-08",
        value: 1.12,
        effectiveAt: "2026-03-08T00:00:00.000Z",
        source: "bgeometrics"
      },
      {
        day: "2026-03-09",
        value: 1.09,
        effectiveAt: "2026-03-09T00:00:00.000Z",
        source: "bgeometrics"
      }
    ]);
  });

  it("maps CoinGecko market chart to SMA200W", async () => {
    const provider = new CoinGeckoPriceAthProvider({
      httpClient: mockHttpClient,
      baseUrl: "https://api.coingecko.com/api/v3"
    });

    const result = await provider.fetchSma200w("BTC");

    expect(result.value).toBeCloseTo(10699.5);
    expect(result.effectiveAt).toBe("2029-10-31T00:00:00.000Z");
    expect(result.source).toBe("coingecko");
  });

  it("throws when historical points are fewer than 1400", async () => {
    const provider = new CoinGeckoPriceAthProvider({
      httpClient: {
        async getJson<T>() {
          return {
            prices: Array.from({ length: 1399 }, (_, index) => [Date.UTC(2026, 0, 1 + index), 10000])
          } as T;
        }
      },
      baseUrl: "https://api.coingecko.com/api/v3"
    });

    await expect(provider.fetchSma200w("BTC")).rejects.toThrow(/1400/);
  });

  it("falls back to Binance when CoinGecko historical range is restricted", async () => {
    const provider = new CoinGeckoPriceAthProvider({
      httpClient: {
        async getJson<T>(url: string): Promise<T> {
          if (url.includes("market_chart")) {
            return {
              status: {
                error_code: 10012,
                error_message: "restricted historical range"
              }
            } as T;
          }

          if (url.includes("endTime=")) {
            return Array.from({ length: 1000 }, (_, index) => [
              index + 1,
              "0",
              "0",
              "0",
              String(index + 1),
              "0",
              index + 1
            ]) as T;
          }

          return Array.from({ length: 1000 }, (_, index) => [
            index + 1001,
            "0",
            "0",
            "0",
            String(index + 1001),
            "0",
            index + 1001
          ]) as T;
        }
      },
      baseUrl: "https://api.coingecko.com/api/v3",
      binanceBaseUrl: "https://api.binance.com"
    });

    const result = await provider.fetchSma200w("BTC");

    expect(result.value).toBeCloseTo(1300.5);
    expect(result.effectiveAt).toBe("1970-01-01T00:00:02.000Z");
    expect(result.source).toBe("binance");
  });

  it("falls back to Binance for daily close series when CoinGecko range is restricted", async () => {
    const provider = new CoinGeckoPriceAthProvider({
      httpClient: {
        async getJson<T>(url: string): Promise<T> {
          if (url.includes("market_chart/range")) {
            return {
              status: {
                error_code: 10012,
                error_message: "restricted historical range"
              }
            } as T;
          }

          return Array.from({ length: 5 }, (_, index) => [
            Date.UTC(2026, 2, 1 + index),
            "0",
            "0",
            "0",
            String(100 + index),
            "0",
            Date.UTC(2026, 2, 1 + index)
          ]) as T;
        }
      },
      baseUrl: "https://api.coingecko.com/api/v3",
      binanceBaseUrl: "https://api.binance.com"
    });

    const result = await provider.fetchDailyCloseSeries("BTC", {
      startDay: "2026-03-01",
      endDay: "2026-03-03"
    });

    expect(result).toEqual([
      {
        day: "2026-03-01",
        close: 100,
        effectiveAt: "2026-03-01T00:00:00.000Z",
        source: "binance"
      },
      {
        day: "2026-03-02",
        close: 101,
        effectiveAt: "2026-03-02T00:00:00.000Z",
        source: "binance"
      },
      {
        day: "2026-03-03",
        close: 102,
        effectiveAt: "2026-03-03T00:00:00.000Z",
        source: "binance"
      }
    ]);
  });

  it("maps supply-profit/loss series and aligns by day intersection", async () => {
    const provider = new BGeometricsMvrvProvider({
      httpClient: {
        async getJson<T>(url: string): Promise<T> {
          if (url.includes("/supply-profit")) {
            return [
              { d: "2026-03-08", unixTs: 1772928000, supplyProfit: 9_100_000 },
              { d: "2026-03-09", unixTs: 1773014400, supplyProfit: 9_200_000 }
            ] as T;
          }

          return [
            { d: "2026-03-09", unixTs: 1773014400, supplyLoss: 10_000_000 },
            { d: "2026-03-10", unixTs: 1773100800, supplyLoss: 10_100_000 }
          ] as T;
        }
      },
      baseUrl: "https://bitcoin-data.com"
    });

    const result = await provider.fetchSupplyProfitLossSeries("BTC", {
      startDay: "2026-03-08",
      endDay: "2026-03-10"
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      day: "2026-03-09",
      effectiveAt: "2026-03-09T00:00:00.000Z",
      supplyProfit: 9_200_000,
      supplyLoss: 10_000_000,
      source: "bgeometrics"
    });
  });
});
