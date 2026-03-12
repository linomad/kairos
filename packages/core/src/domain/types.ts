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
export type ThresholdProfileId = "v0.3";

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

export interface ThresholdProfile {
  id: ThresholdProfileId;
  decision: {
    mvrv: {
      lowValuation: number;
      lowValuationObservation: number;
      heat: number;
      holdCaution: number;
    };
    priceToSma200w: {
      lowValuation: number;
      lowValuationObservation: number;
      heat: number;
      holdCaution: number;
    };
    drawdown: {
      deep: number;
      shallow: number;
    };
    supply: {
      supportLossShare: number;
      supportDelta30d: number;
      contradictLossShare: number;
      contradictDelta30d: number;
    };
  };
}

export interface BacktestOptions {
  from?: string;
  to?: string;
  profile?: ThresholdProfileId;
}

export interface BacktestForwardReturnStats {
  windowDays: 30 | 90 | 180;
  samples: number;
  avgReturnPct: number;
  medianReturnPct: number;
  positiveRate: number;
  minReturnPct: number;
  maxReturnPct: number;
}

export interface BacktestDistributions {
  marketPosition: Record<MarketPosition, number>;
  buyBias: Record<BuyBias, number>;
  holdBias: Record<HoldBias, number>;
  confidence: Record<ConfidenceLevel, number>;
}

export interface BacktestDay {
  day: string;
  close: number;
  marketPosition: MarketPosition;
  buyBias: BuyBias;
  holdBias: HoldBias;
  confidence: ConfidenceLevel;
  forwardReturn30d?: number;
  forwardReturn90d?: number;
  forwardReturn180d?: number;
}

export interface BacktestResult {
  asset: AssetId;
  profile: ThresholdProfileId;
  generatedAt: string;
  from: string;
  to: string;
  totalDays: number;
  evaluatedDays: number;
  fullCoreDays: number;
  coverageRatio: number;
  missingCoreDays: number;
  warnings: string[];
  distributions: BacktestDistributions;
  forwardReturns: BacktestForwardReturnStats[];
  maxDrawdownPct: number;
  days?: BacktestDay[];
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
