import { describe, expect, it } from "vitest";

import { BGeometricsMvrvProvider } from "../src/infrastructure/providers/bgeometricsProvider";
import { CoinGeckoPriceAthProvider } from "../src/infrastructure/providers/coingeckoProvider";

const mockHttpClient = {
  async getJson<T>(url: string): Promise<T> {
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
});
