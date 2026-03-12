import type { AssetId, ProviderHealth } from "../../domain/types";

export interface ProviderMetricPoint {
  value: number;
  effectiveAt: string;
  source: string;
}

export interface SupplyProfitLossSeriesPoint {
  day: string;
  effectiveAt: string;
  supplyProfit: number;
  supplyLoss: number;
  source: string;
}

export interface PriceAthPayload {
  price: ProviderMetricPoint;
  ath: ProviderMetricPoint;
}

export interface PriceAthProvider {
  name: string;
  fetchPriceAth(asset: AssetId): Promise<PriceAthPayload>;
  fetchSma200w(asset: AssetId): Promise<ProviderMetricPoint>;
  checkHealth(): Promise<ProviderHealth>;
}

export interface MvrvProvider {
  name: string;
  fetchMvrv(asset: AssetId): Promise<ProviderMetricPoint>;
  fetchSupplyProfitLossSeries(
    asset: AssetId,
    range: {
      startDay: string;
      endDay: string;
    }
  ): Promise<SupplyProfitLossSeriesPoint[]>;
  checkHealth(): Promise<ProviderHealth>;
  checkSupplyHealth(): Promise<ProviderHealth>;
}
