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

export interface DailyClosePoint {
  day: string;
  close: number;
  effectiveAt: string;
  source: string;
}

export interface MvrvSeriesPoint {
  day: string;
  value: number;
  effectiveAt: string;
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
  fetchDailyCloseSeries(
    asset: AssetId,
    range: {
      startDay: string;
      endDay: string;
    }
  ): Promise<DailyClosePoint[]>;
  checkHealth(): Promise<ProviderHealth>;
}

export interface MvrvProvider {
  name: string;
  fetchMvrv(asset: AssetId): Promise<ProviderMetricPoint>;
  fetchMvrvSeries(
    asset: AssetId,
    range: {
      startDay: string;
      endDay: string;
    }
  ): Promise<MvrvSeriesPoint[]>;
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
