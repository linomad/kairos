export type AssetId = "BTC";

export type MetricName =
  | "PRICE"
  | "ATH"
  | "DRAWDOWN"
  | "MVRV"
  | "SMA200W"
  | "SUPPLYPROFIT"
  | "SUPPLYLOSS";

export type ConfidenceLevel = "high" | "medium" | "low";

export type MarketPosition = "高位区" | "中性区" | "中性偏低区" | "低估观察区" | "底部构建区";

export type BuyBias = "不建议买入" | "可以开始观察" | "可考虑小仓位试探" | "可考虑分批布局";

export type HoldBias = "继续持有" | "谨慎持有" | "暂不建议卖出";

export type ProviderStatus = "up" | "degraded" | "down";

export interface AnalysisSignal {
  metric: MetricName | "SYSTEM";
  message: string;
  severity: "info" | "warning";
}

export interface MetricSnapshot {
  metric: MetricName;
  asset: AssetId;
  value: number;
  source: string;
  fetchedAt: string;
  effectiveAt?: string;
  freshnessHours: number;
  stale: boolean;
  confidence: ConfidenceLevel;
  fromCache: boolean;
}

export interface AnalyzeResult {
  asset: AssetId;
  timestamp: string;
  marketPosition: MarketPosition;
  buyBias: BuyBias;
  holdBias: HoldBias;
  confidence: ConfidenceLevel;
  summary: string;
  supportingSignals: AnalysisSignal[];
  contradictingSignals: AnalysisSignal[];
  staleDataWarnings: string[];
  metrics: MetricSnapshot[];
}

export interface MetricsResult {
  asset: AssetId;
  timestamp: string;
  metrics: MetricSnapshot[];
  staleDataWarnings: string[];
}

export interface SingleMetricResult {
  asset: AssetId;
  timestamp: string;
  metric: MetricSnapshot;
  staleDataWarnings: string[];
}

export interface QueryOptions {
  forceRefresh?: boolean;
}

export interface ProviderHealth {
  provider: string;
  metric: MetricName;
  status: ProviderStatus;
  latencyMs: number;
  lastSuccessAt?: string;
  message?: string;
}

export interface ProvidersCheckResult {
  timestamp: string;
  checks: ProviderHealth[];
}

export interface DecisionInput {
  asset: AssetId;
  timestamp: string;
  metrics: {
    price: MetricSnapshot;
    ath: MetricSnapshot;
    drawdown: MetricSnapshot;
    mvrv?: MetricSnapshot;
    sma200w?: MetricSnapshot;
    supplyProfit?: MetricSnapshot;
    supplyLoss?: MetricSnapshot;
  };
  supplyTrend?: {
    lossShare: number;
    delta30d: number;
    windowDays: number;
    latestDay: string;
  };
  staleDataWarnings: string[];
}

export interface DecisionOutput {
  marketPosition: MarketPosition;
  buyBias: BuyBias;
  holdBias: HoldBias;
  confidence: ConfidenceLevel;
  summary: string;
  supportingSignals: AnalysisSignal[];
  contradictingSignals: AnalysisSignal[];
  staleDataWarnings: string[];
}
