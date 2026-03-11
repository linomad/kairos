import { z } from "zod";

import type { AssetId, ProviderHealth } from "../../domain/types";
import type { HttpClient } from "../http/httpClient";
import type { MvrvProvider, ProviderMetricPoint } from "./types";

const BGeometricsMvrvSchema = z.object({
  d: z.string(),
  unixTs: z.string(),
  mvrv: z.string()
});

interface BGeometricsProviderOptions {
  httpClient: HttpClient;
  baseUrl: string;
}

export class BGeometricsMvrvProvider implements MvrvProvider {
  readonly name = "bgeometrics";

  constructor(private readonly options: BGeometricsProviderOptions) {}

  async fetchMvrv(asset: AssetId): Promise<ProviderMetricPoint> {
    if (asset !== "BTC") {
      throw new Error(`Asset ${asset} is not supported in MVP0.1`);
    }

    const response = await this.options.httpClient.getJson<unknown>(`${this.options.baseUrl}/v1/mvrv/1`);
    const parsed = BGeometricsMvrvSchema.parse(response);

    return {
      value: Number(parsed.mvrv),
      effectiveAt: new Date(`${parsed.d}T00:00:00.000Z`).toISOString(),
      source: this.name
    };
  }

  async checkHealth(): Promise<ProviderHealth> {
    const startedAt = Date.now();

    try {
      await this.fetchMvrv("BTC");

      return {
        provider: this.name,
        metric: "mvrv",
        status: "up",
        latencyMs: Date.now() - startedAt,
        lastSuccessAt: new Date().toISOString()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown provider error";
      const lowered = message.toLowerCase();
      const status = lowered.includes("rate limit") ? "degraded" : "down";

      return {
        provider: this.name,
        metric: "mvrv",
        status,
        latencyMs: Date.now() - startedAt,
        message
      };
    }
  }
}
