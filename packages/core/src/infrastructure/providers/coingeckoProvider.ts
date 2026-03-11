import { z } from "zod";

import type { AssetId, ProviderHealth } from "../../domain/types";
import type { HttpClient } from "../http/httpClient";
import type { PriceAthPayload, PriceAthProvider } from "./types";

const CoinGeckoResponseSchema = z.object({
  market_data: z.object({
    current_price: z.object({
      usd: z.number()
    }),
    ath: z.object({
      usd: z.number()
    }),
    ath_date: z.object({
      usd: z.string()
    })
  }),
  last_updated: z.string()
});

interface CoinGeckoProviderOptions {
  httpClient: HttpClient;
  baseUrl: string;
}

export class CoinGeckoPriceAthProvider implements PriceAthProvider {
  readonly name = "coingecko";

  constructor(private readonly options: CoinGeckoProviderOptions) {}

  async fetchPriceAth(asset: AssetId): Promise<PriceAthPayload> {
    if (asset !== "BTC") {
      throw new Error(`Asset ${asset} is not supported in MVP0.1`);
    }

    const url = `${this.options.baseUrl}/coins/bitcoin?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`;
    const response = await this.options.httpClient.getJson<unknown>(url);
    const parsed = CoinGeckoResponseSchema.parse(response);

    return {
      price: {
        value: parsed.market_data.current_price.usd,
        effectiveAt: parsed.last_updated,
        source: this.name
      },
      ath: {
        value: parsed.market_data.ath.usd,
        // Freshness should track data snapshot update time, not the historical ATH occurrence timestamp.
        effectiveAt: parsed.last_updated,
        source: this.name
      }
    };
  }

  async checkHealth(): Promise<ProviderHealth> {
    const startedAt = Date.now();

    try {
      await this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/ping`);

      return {
        provider: this.name,
        metric: "price",
        status: "up",
        latencyMs: Date.now() - startedAt,
        lastSuccessAt: new Date().toISOString()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown provider error";

      return {
        provider: this.name,
        metric: "price",
        status: "down",
        latencyMs: Date.now() - startedAt,
        message
      };
    }
  }
}
