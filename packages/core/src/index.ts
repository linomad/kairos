import { CryptoCoreService } from "./application/service";
import type {
  AnalyzeResult,
  AssetId,
  BacktestOptions,
  BacktestResult,
  MetricName,
  MetricsResult,
  ProvidersCheckResult,
  QueryOptions,
  SingleMetricResult
} from "./domain/types";
import { FileCacheStore } from "./infrastructure/cache/fileCache";
import { loadConfig } from "./infrastructure/config";
import { UndiciHttpClient } from "./infrastructure/http/httpClient";
import { BGeometricsMvrvProvider } from "./infrastructure/providers/bgeometricsProvider";
import { CoinGeckoPriceAthProvider } from "./infrastructure/providers/coingeckoProvider";

export * from "./domain/types";
export * from "./application/service";
export * from "./infrastructure/cache/fileCache";

let defaultService: CryptoCoreService | null = null;

function getDefaultService(): CryptoCoreService {
  if (defaultService) {
    return defaultService;
  }

  const config = loadConfig();
  const httpClient = new UndiciHttpClient(config.requestTimeoutMs);

  defaultService = new CryptoCoreService({
    cache: new FileCacheStore(config.cacheDir),
    priceAthProvider: new CoinGeckoPriceAthProvider({
      httpClient,
      baseUrl: config.endpoints.coingeckoBaseUrl,
      binanceBaseUrl: config.endpoints.binanceBaseUrl
    }),
    mvrvProvider: new BGeometricsMvrvProvider({
      httpClient,
      baseUrl: config.endpoints.bgeometricsBaseUrl
    }),
    freshness: config.freshness
  });

  return defaultService;
}

export async function analyze(asset: AssetId, options?: QueryOptions): Promise<AnalyzeResult> {
  return getDefaultService().analyze(asset, options);
}

export async function getMetrics(asset: AssetId, options?: QueryOptions): Promise<MetricsResult> {
  return getDefaultService().getMetrics(asset, options);
}

export async function getMetric(
  asset: AssetId,
  metricName: MetricName,
  options?: QueryOptions
): Promise<SingleMetricResult> {
  return getDefaultService().getMetric(asset, metricName, options);
}

export async function providersCheck(): Promise<ProvidersCheckResult> {
  return getDefaultService().providersCheck();
}

export async function runBacktest(asset: AssetId, options?: BacktestOptions): Promise<BacktestResult> {
  return getDefaultService().runBacktest(asset, options);
}
