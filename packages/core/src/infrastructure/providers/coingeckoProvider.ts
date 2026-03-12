import { z } from "zod";

import type { AssetId, ProviderHealth } from "../../domain/types";
import type { HttpClient } from "../http/httpClient";
import type { DailyClosePoint, PriceAthPayload, PriceAthProvider, ProviderMetricPoint } from "./types";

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

const CoinGeckoMarketChartSchema = z.object({
  prices: z.array(z.tuple([z.number(), z.number()]))
});

interface CoinGeckoProviderOptions {
  httpClient: HttpClient;
  baseUrl: string;
  binanceBaseUrl?: string;
}

export class CoinGeckoPriceAthProvider implements PriceAthProvider {
  readonly name = "coingecko";
  private readonly binanceBaseUrl: string;

  constructor(private readonly options: CoinGeckoProviderOptions) {
    this.binanceBaseUrl = options.binanceBaseUrl ?? "https://api.binance.com";
  }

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

  async fetchSma200w(asset: AssetId): Promise<ProviderMetricPoint> {
    if (asset !== "BTC") {
      throw new Error(`Asset ${asset} is not supported in MVP0.1`);
    }

    const url = `${this.options.baseUrl}/coins/bitcoin/market_chart?vs_currency=usd&days=2000&interval=daily`;

    let response: unknown;
    try {
      response = await this.options.httpClient.getJson<unknown>(url);
    } catch {
      return this.fetchSma200wFromBinance();
    }

    const parsed = CoinGeckoMarketChartSchema.safeParse(response);
    if (!parsed.success) {
      return this.fetchSma200wFromBinance();
    }

    if (parsed.data.prices.length < 1400) {
      throw new Error(`SMA200W requires at least 1400 daily price points, got ${parsed.data.prices.length}`);
    }

    const window = parsed.data.prices.slice(-1400);
    const sum = window.reduce((acc, [, close]) => acc + close, 0);
    const lastPoint = window[window.length - 1];

    return {
      value: sum / window.length,
      effectiveAt: new Date(lastPoint[0]).toISOString(),
      source: this.name
    };
  }

  async fetchDailyCloseSeries(
    asset: AssetId,
    range: {
      startDay: string;
      endDay: string;
    }
  ): Promise<DailyClosePoint[]> {
    if (asset !== "BTC") {
      throw new Error(`Asset ${asset} is not supported in MVP0.4`);
    }

    const fromSeconds = this.toUnixSeconds(range.startDay);
    const toSeconds = this.toUnixSeconds(range.endDay) + 86_399;
    const url = `${this.options.baseUrl}/coins/bitcoin/market_chart/range?vs_currency=usd&from=${fromSeconds}&to=${toSeconds}`;

    let response: unknown;
    try {
      response = await this.options.httpClient.getJson<unknown>(url);
    } catch {
      return this.fetchDailyCloseSeriesFromBinance(range);
    }

    const parsed = CoinGeckoMarketChartSchema.safeParse(response);
    if (!parsed.success || parsed.data.prices.length === 0) {
      return this.fetchDailyCloseSeriesFromBinance(range);
    }

    const byDay = new Map<string, DailyClosePoint>();

    for (const [timestamp, close] of parsed.data.prices) {
      const day = this.toUtcDay(timestamp);
      if (day < range.startDay || day > range.endDay) {
        continue;
      }

      byDay.set(day, {
        day,
        close,
        effectiveAt: `${day}T00:00:00.000Z`,
        source: this.name
      });
    }

    const ordered = [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day));
    if (ordered.length > 0) {
      return ordered;
    }

    return this.fetchDailyCloseSeriesFromBinance(range);
  }

  async checkHealth(): Promise<ProviderHealth> {
    const startedAt = Date.now();

    try {
      await this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/ping`);

      return {
        provider: this.name,
        metric: "PRICE",
        status: "up",
        latencyMs: Date.now() - startedAt,
        lastSuccessAt: new Date().toISOString()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown provider error";

      return {
        provider: this.name,
        metric: "PRICE",
        status: "down",
        latencyMs: Date.now() - startedAt,
        message
      };
    }
  }

  private async fetchSma200wFromBinance(): Promise<ProviderMetricPoint> {
    const latestUrl = `${this.binanceBaseUrl}/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=1000`;
    const latestRaw = await this.options.httpClient.getJson<unknown>(latestUrl);
    const latest = this.parseBinanceKlines(latestRaw);

    const firstOpenTime = latest[0]?.openTime;
    if (typeof firstOpenTime !== "number") {
      throw new Error("Unable to fetch SMA200W from Binance: missing first open time");
    }

    const olderUrl = `${this.binanceBaseUrl}/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=1000&endTime=${firstOpenTime - 1}`;
    const olderRaw = await this.options.httpClient.getJson<unknown>(olderUrl);
    const older = this.parseBinanceKlines(olderRaw);

    const combined = [...older, ...latest];
    if (combined.length < 1400) {
      throw new Error(`SMA200W requires at least 1400 daily price points, got ${combined.length}`);
    }

    const window = combined.slice(-1400);
    const sum = window.reduce((acc, item) => acc + item.close, 0);
    const last = window[window.length - 1];

    return {
      value: sum / window.length,
      effectiveAt: new Date(last.closeTime).toISOString(),
      source: "binance"
    };
  }

  private async fetchDailyCloseSeriesFromBinance(range: {
    startDay: string;
    endDay: string;
  }): Promise<DailyClosePoint[]> {
    const startTime = this.toUnixMillis(range.startDay);
    const endTime = this.toUnixMillis(range.endDay) + (24 * 60 * 60 * 1000) - 1;
    const stepMs = 24 * 60 * 60 * 1000;

    const rows: Array<{ openTime: number; close: number; closeTime: number }> = [];
    let cursor = startTime;

    while (cursor <= endTime) {
      const url = `${this.binanceBaseUrl}/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=1000&startTime=${cursor}&endTime=${endTime}`;
      const raw = await this.options.httpClient.getJson<unknown>(url);
      const parsed = this.parseBinanceKlines(raw);

      if (parsed.length === 0) {
        break;
      }

      rows.push(...parsed);

      const lastOpenTime = parsed[parsed.length - 1].openTime;
      const nextCursor = lastOpenTime + stepMs;
      if (nextCursor <= cursor) {
        break;
      }
      cursor = nextCursor;
    }

    if (rows.length === 0) {
      throw new Error("Unable to fetch daily close series from Binance");
    }

    const byDay = new Map<string, DailyClosePoint>();
    for (const row of rows) {
      const day = this.toUtcDay(row.openTime);
      if (day < range.startDay || day > range.endDay) {
        continue;
      }

      byDay.set(day, {
        day,
        close: row.close,
        effectiveAt: new Date(row.closeTime).toISOString(),
        source: "binance"
      });
    }

    return [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day));
  }

  private parseBinanceKlines(raw: unknown): Array<{ openTime: number; close: number; closeTime: number }> {
    if (!Array.isArray(raw)) {
      throw new Error("Unexpected Binance kline payload");
    }

    return raw.map((item) => {
      if (!Array.isArray(item) || item.length < 7) {
        throw new Error("Unexpected Binance kline row");
      }

      const openTime = Number(item[0]);
      const close = Number(item[4]);
      const closeTime = Number(item[6]);

      if (!Number.isFinite(openTime) || !Number.isFinite(close) || !Number.isFinite(closeTime)) {
        throw new Error("Invalid Binance kline numeric fields");
      }

      return { openTime, close, closeTime };
    });
  }

  private toUnixSeconds(day: string): number {
    return Math.floor(this.toUnixMillis(day) / 1000);
  }

  private toUnixMillis(day: string): number {
    return Date.parse(`${day}T00:00:00.000Z`);
  }

  private toUtcDay(timestampMs: number): string {
    return new Date(timestampMs).toISOString().slice(0, 10);
  }
}
