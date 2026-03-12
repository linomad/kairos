import { z } from "zod";

import type { AssetId, ProviderHealth } from "../../domain/types";
import type { HttpClient } from "../http/httpClient";
import type {
  MvrvProvider,
  MvrvSeriesPoint,
  ProviderMetricPoint,
  SupplyProfitLossSeriesPoint
} from "./types";

const BGeometricsMvrvSchema = z.object({
  d: z.string(),
  unixTs: z.union([z.string(), z.number()]),
  mvrv: z.string()
});

const BGeometricsSupplyProfitRowSchema = z.object({
  d: z.string(),
  unixTs: z.union([z.string(), z.number()]),
  supplyProfit: z.coerce.number()
});

const BGeometricsSupplyLossRowSchema = z.object({
  d: z.string(),
  unixTs: z.union([z.string(), z.number()]),
  supplyLoss: z.coerce.number()
});

const BGeometricsSupplyProfitSeriesSchema = z.array(BGeometricsSupplyProfitRowSchema);
const BGeometricsSupplyLossSeriesSchema = z.array(BGeometricsSupplyLossRowSchema);
const BGeometricsMvrvSeriesSchema = z.array(BGeometricsMvrvSchema);

interface BGeometricsProviderOptions {
  httpClient: HttpClient;
  baseUrl: string;
}

export class BGeometricsMvrvProvider implements MvrvProvider {
  readonly name = "bgeometrics";

  constructor(private readonly options: BGeometricsProviderOptions) {}

  async fetchMvrv(asset: AssetId): Promise<ProviderMetricPoint> {
    this.assertSupportedAsset(asset);

    const response = await this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/v1/mvrv/1`);
    const parsed = BGeometricsMvrvSchema.parse(response);

    return {
      value: Number(parsed.mvrv),
      effectiveAt: new Date(`${parsed.d}T00:00:00.000Z`).toISOString(),
      source: this.name
    };
  }

  async fetchMvrvSeries(
    asset: AssetId,
    range: {
      startDay: string;
      endDay: string;
    }
  ): Promise<MvrvSeriesPoint[]> {
    this.assertSupportedAsset(asset);

    const query = `startday=${encodeURIComponent(range.startDay)}&endday=${encodeURIComponent(range.endDay)}`;
    const response = await this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/v1/mvrv?${query}`);
    const parsed = BGeometricsMvrvSeriesSchema.parse(response);

    return parsed.map((item) => ({
      day: item.d,
      value: Number(item.mvrv),
      effectiveAt: new Date(`${item.d}T00:00:00.000Z`).toISOString(),
      source: this.name
    }));
  }

  async fetchSupplyProfitLossSeries(
    asset: AssetId,
    range: {
      startDay: string;
      endDay: string;
    }
  ): Promise<SupplyProfitLossSeriesPoint[]> {
    this.assertSupportedAsset(asset);

    const query = `startday=${encodeURIComponent(range.startDay)}&endday=${encodeURIComponent(range.endDay)}`;
    const [supplyProfitRaw, supplyLossRaw] = await Promise.all([
      this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/v1/supply-profit?${query}`),
      this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/v1/supply-loss?${query}`)
    ]);

    const supplyProfit = BGeometricsSupplyProfitSeriesSchema.parse(supplyProfitRaw);
    const supplyLoss = BGeometricsSupplyLossSeriesSchema.parse(supplyLossRaw);

    const profitByDay = new Map(supplyProfit.map((item) => [item.d, item.supplyProfit]));
    const lossByDay = new Map(supplyLoss.map((item) => [item.d, item.supplyLoss]));

    const intersectionDays = [...profitByDay.keys()]
      .filter((day) => lossByDay.has(day))
      .sort((left, right) => left.localeCompare(right));

    return intersectionDays.map((day) => ({
      day,
      effectiveAt: new Date(`${day}T00:00:00.000Z`).toISOString(),
      supplyProfit: profitByDay.get(day) ?? 0,
      supplyLoss: lossByDay.get(day) ?? 0,
      source: this.name
    }));
  }

  async checkHealth(): Promise<ProviderHealth> {
    const startedAt = Date.now();

    try {
      await this.fetchMvrv("BTC");

      return {
        provider: this.name,
        metric: "MVRV",
        status: "up",
        latencyMs: Date.now() - startedAt,
        lastSuccessAt: new Date().toISOString()
      };
    } catch (error) {
      const { message, status } = this.toHealthError(error);

      return {
        provider: this.name,
        metric: "MVRV",
        status,
        latencyMs: Date.now() - startedAt,
        message
      };
    }
  }

  async checkSupplyHealth(): Promise<ProviderHealth> {
    const startedAt = Date.now();

    try {
      const latest = await this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/v1/supply-loss/1`);
      BGeometricsSupplyLossRowSchema.parse(latest);

      return {
        provider: this.name,
        metric: "SUPPLYLOSS",
        status: "up",
        latencyMs: Date.now() - startedAt,
        lastSuccessAt: new Date().toISOString()
      };
    } catch (error) {
      const { message, status } = this.toHealthError(error);

      return {
        provider: this.name,
        metric: "SUPPLYLOSS",
        status,
        latencyMs: Date.now() - startedAt,
        message
      };
    }
  }

  private assertSupportedAsset(asset: AssetId): void {
    if (asset !== "BTC") {
      throw new Error(`Asset ${asset} is not supported in MVP0.3`);
    }
  }

  private toHealthError(error: unknown): {
    message: string;
    status: ProviderHealth["status"];
  } {
    const message = error instanceof Error ? error.message : "Unknown provider error";
    const lowered = message.toLowerCase();
    const status = lowered.includes("rate limit") || lowered.includes("429") ? "degraded" : "down";
    return { message, status };
  }
}
