import { evaluateDecision } from "../domain/decision";
import { getThresholdProfile } from "../domain/thresholdProfile";
import type {
  AnalyzeResult,
  AssetId,
  BacktestDistributions,
  BacktestForwardReturnStats,
  BacktestOptions,
  BacktestResult,
  ConfidenceLevel,
  MetricName,
  MetricSnapshot,
  MetricsResult,
  ProviderHealth,
  ProvidersCheckResult,
  QueryOptions,
  SingleMetricResult
} from "../domain/types";
import type { CacheStore } from "../infrastructure/cache/fileCache";
import type {
  DailyClosePoint,
  MvrvSeriesPoint,
  MvrvProvider,
  PriceAthProvider,
  ProviderMetricPoint,
  SupplyProfitLossSeriesPoint
} from "../infrastructure/providers/types";

export interface FreshnessPolicy {
  priceHours: number;
  athHours: number;
  mvrvCacheFirstHours: number;
  mvrvHours: number;
  mvrvMaxHours: number;
  sma200wCacheFirstHours: number;
  sma200wHours: number;
  supplyCacheFirstHours: number;
  supplyHours: number;
  supplyMaxHours: number;
  supplyTrendWindowDays: number;
}

export interface CryptoCoreServiceDeps {
  cache: CacheStore;
  priceAthProvider: PriceAthProvider;
  mvrvProvider: MvrvProvider;
  now?: () => Date;
  freshness?: FreshnessPolicy;
}

interface BaseMetricsResult {
  timestamp: string;
  price: MetricSnapshot;
  ath: MetricSnapshot;
  drawdown: MetricSnapshot;
  mvrv?: MetricSnapshot;
  sma200w?: MetricSnapshot;
  supplyProfit?: MetricSnapshot;
  supplyLoss?: MetricSnapshot;
  supplyTrend?: {
    lossShare: number;
    delta30d: number;
    windowDays: number;
    latestDay: string;
  };
  staleDataWarnings: string[];
}

const DEFAULT_FRESHNESS: FreshnessPolicy = {
  priceHours: 1,
  athHours: 24 * 7,
  mvrvCacheFirstHours: 24,
  mvrvHours: 72,
  mvrvMaxHours: 24 * 7,
  sma200wCacheFirstHours: 24,
  sma200wHours: 48,
  supplyCacheFirstHours: 24,
  supplyHours: 72,
  supplyMaxHours: 24 * 7,
  supplyTrendWindowDays: 30
};

interface ProviderRetryState {
  nextRetryAt?: string;
  lastFailureReason?: string;
}

interface SupplyCachePayload {
  supplyProfit: ProviderMetricPoint;
  supplyLoss: ProviderMetricPoint;
  lossShare: number;
  delta30d: number;
  windowDays: number;
  latestDay: string;
}

interface BacktestDateRange {
  from: string;
  to: string;
}

const BACKTEST_FORWARD_WINDOWS: Array<30 | 90 | 180> = [30, 90, 180];

function isRateLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return message.includes("429") || message.includes("rate limit");
}

function assertSupportedAsset(asset: string): asserts asset is AssetId {
  if (asset !== "BTC") {
    throw new Error(`Asset ${asset} is not supported in MVP0.3`);
  }
}

function freshnessHours(now: Date, effectiveAt: string): number {
  const value = (now.getTime() - new Date(effectiveAt).getTime()) / (1000 * 60 * 60);
  if (Number.isNaN(value) || value < 0) {
    return 0;
  }

  return value;
}

function minConfidence(left: ConfidenceLevel, right: ConfidenceLevel): ConfidenceLevel {
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return rank[left] > rank[right] ? left : right;
}

function toUtcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftUtcDays(day: string, deltaDays: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return toUtcDay(date);
}

function parseUtcDay(day: string): Date {
  const parsed = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || toUtcDay(parsed) !== day) {
    throw new Error(`Invalid UTC day format: ${day}. Expected YYYY-MM-DD.`);
  }
  return parsed;
}

function resolveBacktestRange(nowDate: Date, options: BacktestOptions): BacktestDateRange {
  const defaultFrom = "2018-01-01";
  const from = options.from ?? defaultFrom;
  const to = options.to ?? toUtcDay(nowDate);

  const fromDate = parseUtcDay(from);
  const toDate = parseUtcDay(to);
  if (fromDate.getTime() > toDate.getTime()) {
    throw new Error(`Invalid backtest range: from (${from}) must be on or before to (${to}).`);
  }

  return { from, to };
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  return sorted[mid];
}

function mvrvStateKey(asset: AssetId): string {
  return `${asset.toLowerCase()}:bgeometrics:mvrv:state`;
}

function supplyStateKey(asset: AssetId): string {
  return `${asset.toLowerCase()}:bgeometrics:supply:state`;
}

export class CryptoCoreService {
  private readonly now: () => Date;
  private readonly freshness: FreshnessPolicy;

  constructor(private readonly deps: CryptoCoreServiceDeps) {
    this.now = deps.now ?? (() => new Date());
    this.freshness = deps.freshness ?? DEFAULT_FRESHNESS;
  }

  async analyze(asset: AssetId, options: QueryOptions = {}): Promise<AnalyzeResult> {
    const metricsResult = await this.getBaseMetrics(asset, options);

    const decision = evaluateDecision({
      asset,
      timestamp: metricsResult.timestamp,
      metrics: {
        price: metricsResult.price,
        ath: metricsResult.ath,
        drawdown: metricsResult.drawdown,
        mvrv: metricsResult.mvrv,
        sma200w: metricsResult.sma200w,
        supplyProfit: metricsResult.supplyProfit,
        supplyLoss: metricsResult.supplyLoss
      },
      supplyTrend: metricsResult.supplyTrend,
      staleDataWarnings: metricsResult.staleDataWarnings
    });

    const metrics = [metricsResult.price, metricsResult.ath, metricsResult.drawdown];
    if (metricsResult.mvrv) {
      metrics.push(metricsResult.mvrv);
    }
    if (metricsResult.sma200w) {
      metrics.push(metricsResult.sma200w);
    }
    if (metricsResult.supplyProfit) {
      metrics.push(metricsResult.supplyProfit);
    }
    if (metricsResult.supplyLoss) {
      metrics.push(metricsResult.supplyLoss);
    }

    return {
      asset,
      timestamp: metricsResult.timestamp,
      ...decision,
      metrics
    };
  }

  async getMetrics(asset: AssetId, options: QueryOptions = {}): Promise<MetricsResult> {
    const result = await this.getBaseMetrics(asset, options);
    const metrics = [result.price, result.ath, result.drawdown];

    if (result.mvrv) {
      metrics.push(result.mvrv);
    }
    if (result.sma200w) {
      metrics.push(result.sma200w);
    }
    if (result.supplyProfit) {
      metrics.push(result.supplyProfit);
    }
    if (result.supplyLoss) {
      metrics.push(result.supplyLoss);
    }

    return {
      asset,
      timestamp: result.timestamp,
      metrics,
      staleDataWarnings: result.staleDataWarnings
    };
  }

  async getMetric(asset: AssetId, metricName: MetricName, options: QueryOptions = {}): Promise<SingleMetricResult> {
    const supported = new Set<MetricName>([
      "PRICE",
      "ATH",
      "DRAWDOWN",
      "MVRV",
      "SMA200W",
      "SUPPLYPROFIT",
      "SUPPLYLOSS"
    ]);

    if (!supported.has(metricName)) {
      throw new Error(`Metric ${metricName} is not supported in MVP0.3`);
    }

    const result = await this.getMetrics(asset, options);
    const target = result.metrics.find((item) => item.metric === metricName);

    if (!target) {
      throw new Error(`Metric ${metricName} is currently unavailable`);
    }

    return {
      asset,
      timestamp: result.timestamp,
      metric: target,
      staleDataWarnings: result.staleDataWarnings
    };
  }

  async providersCheck(): Promise<ProvidersCheckResult> {
    const asset: AssetId = "BTC";
    const nowDate = this.now();
    const [priceHealth, mvrvHealthRaw, supplyHealthRaw, mvrvState, supplyState] = await Promise.all([
      this.deps.priceAthProvider.checkHealth(),
      this.deps.mvrvProvider.checkHealth(),
      this.deps.mvrvProvider.checkSupplyHealth(),
      this.deps.cache.read<ProviderRetryState>(mvrvStateKey(asset)),
      this.deps.cache.read<ProviderRetryState>(supplyStateKey(asset))
    ]);
    const mvrvHealth = this.applyCooldownState(mvrvHealthRaw, mvrvState, nowDate);
    const supplyHealth = this.applyCooldownState(supplyHealthRaw, supplyState, nowDate);

    return {
      timestamp: nowDate.toISOString(),
      checks: [priceHealth, mvrvHealth, supplyHealth]
    };
  }

  async runBacktest(asset: AssetId, options: BacktestOptions = {}): Promise<BacktestResult> {
    assertSupportedAsset(asset);

    const nowDate = this.now();
    const range = resolveBacktestRange(nowDate, options);
    const profile = getThresholdProfile(options.profile ?? "v0.3");
    const maxForwardWindow = Math.max(...BACKTEST_FORWARD_WINDOWS);
    const latestDay = toUtcDay(nowDate);
    const closeFetchEndCandidate = shiftUtcDays(range.to, maxForwardWindow);
    const closeFetchEnd = closeFetchEndCandidate <= latestDay ? closeFetchEndCandidate : latestDay;
    const warnings = new Set<string>();

    const closeSeriesRaw = await this.deps.priceAthProvider.fetchDailyCloseSeries(asset, {
      startDay: shiftUtcDays(range.from, -1399),
      endDay: closeFetchEnd
    });

    let mvrvSeriesRaw: MvrvSeriesPoint[] = [];
    try {
      mvrvSeriesRaw = await this.deps.mvrvProvider.fetchMvrvSeries(asset, {
        startDay: range.from,
        endDay: range.to
      });
    } catch (error) {
      warnings.add(`MVRV series unavailable in backtest: ${String(error)}`);
    }

    let supplySeriesRaw: SupplyProfitLossSeriesPoint[] = [];
    try {
      supplySeriesRaw = await this.deps.mvrvProvider.fetchSupplyProfitLossSeries(asset, {
        startDay: shiftUtcDays(range.from, -(this.freshness.supplyTrendWindowDays - 1)),
        endDay: range.to
      });
    } catch (error) {
      warnings.add(`SUPPLY series unavailable in backtest: ${String(error)}`);
    }

    const closeSeries = this.sortDailyCloseSeries(closeSeriesRaw);
    const mvrvByDay = new Map(mvrvSeriesRaw.map((item) => [item.day, item]));
    const supplySeries = this.sortSupplySeries(supplySeriesRaw);
    const supplyByDay = new Map(supplySeries.map((item) => [item.day, item]));

    const closeByDay = new Map(closeSeries.map((item) => [item.day, item.close]));
    const evaluationDays = closeSeries.filter((item) => item.day >= range.from && item.day <= range.to);

    if (evaluationDays.length === 0) {
      throw new Error(`No close-price points are available for backtest range ${range.from} -> ${range.to}.`);
    }

    const distributions = this.createBacktestDistributions();
    const forwardReturnsMap = new Map<30 | 90 | 180, number[]>(
      BACKTEST_FORWARD_WINDOWS.map((window) => [window, []])
    );

    let runningAth = 0;
    let runningSmaSum = 0;
    const rollingSmaWindow: number[] = [];
    let maxDrawdownPct = 0;
    let fullCoreDays = 0;
    let evaluatedDays = 0;
    let missingMvrvDays = 0;
    let missingSmaDays = 0;
    let missingSupplyDays = 0;

    let supplyCursor = 0;
    const supplyWindow: SupplyProfitLossSeriesPoint[] = [];

    for (const closePoint of closeSeries) {
      const day = closePoint.day;
      const close = closePoint.close;

      runningAth = Math.max(runningAth, close);
      rollingSmaWindow.push(close);
      runningSmaSum += close;
      if (rollingSmaWindow.length > 1400) {
        const removed = rollingSmaWindow.shift() ?? 0;
        runningSmaSum -= removed;
      }

      while (supplyCursor < supplySeries.length && supplySeries[supplyCursor].day <= day) {
        const point = supplySeries[supplyCursor];
        if (point.supplyProfit + point.supplyLoss > 0) {
          supplyWindow.push(point);
        }
        supplyCursor += 1;
      }

      const supplyWindowStartDay = shiftUtcDays(day, -(this.freshness.supplyTrendWindowDays - 1));
      while (supplyWindow.length > 0 && supplyWindow[0].day < supplyWindowStartDay) {
        supplyWindow.shift();
      }

      if (day < range.from || day > range.to) {
        continue;
      }

      evaluatedDays += 1;

      const fetchedAt = nowDate.toISOString();
      const priceSnapshot = this.createBacktestMetricSnapshot({
        asset,
        metric: "PRICE",
        value: close,
        day,
        source: closePoint.source,
        fetchedAt
      });
      const athSnapshot = this.createBacktestMetricSnapshot({
        asset,
        metric: "ATH",
        value: runningAth,
        day,
        source: closePoint.source,
        fetchedAt
      });
      const drawdownSnapshot = this.buildDrawdown(asset, fetchedAt, priceSnapshot, athSnapshot);
      maxDrawdownPct = Math.min(maxDrawdownPct, drawdownSnapshot.value);

      const mvrvPoint = mvrvByDay.get(day);
      const mvrvSnapshot = mvrvPoint
        ? this.createBacktestMetricSnapshot({
            asset,
            metric: "MVRV",
            value: mvrvPoint.value,
            day,
            source: mvrvPoint.source,
            fetchedAt
          })
        : undefined;

      const sma200wSnapshot = rollingSmaWindow.length >= 1400
        ? this.createBacktestMetricSnapshot({
            asset,
            metric: "SMA200W",
            value: runningSmaSum / 1400,
            day,
            source: closePoint.source,
            fetchedAt
          })
        : undefined;

      const supplyPoint = supplyByDay.get(day);
      const hasValidSupplyPoint = supplyPoint !== undefined && (supplyPoint.supplyProfit + supplyPoint.supplyLoss) > 0;
      const supplyProfitSnapshot = hasValidSupplyPoint
        ? this.createBacktestMetricSnapshot({
            asset,
            metric: "SUPPLYPROFIT",
            value: supplyPoint.supplyProfit,
            day,
            source: supplyPoint.source,
            fetchedAt
          })
        : undefined;
      const supplyLossSnapshot = hasValidSupplyPoint
        ? this.createBacktestMetricSnapshot({
            asset,
            metric: "SUPPLYLOSS",
            value: supplyPoint.supplyLoss,
            day,
            source: supplyPoint.source,
            fetchedAt
          })
        : undefined;
      const supplyTrend = hasValidSupplyPoint && supplyWindow.length >= 2
        ? this.buildSupplyTrendFromWindow(supplyWindow)
        : undefined;

      if (!mvrvSnapshot) {
        missingMvrvDays += 1;
      }
      if (!sma200wSnapshot) {
        missingSmaDays += 1;
      }
      if (!(supplyProfitSnapshot && supplyLossSnapshot && supplyTrend)) {
        missingSupplyDays += 1;
      }

      if (mvrvSnapshot && sma200wSnapshot && supplyProfitSnapshot && supplyLossSnapshot && supplyTrend) {
        fullCoreDays += 1;
      }

      const dayDecision = evaluateDecision(
        {
          asset,
          timestamp: `${day}T00:00:00.000Z`,
          metrics: {
            price: priceSnapshot,
            ath: athSnapshot,
            drawdown: drawdownSnapshot,
            mvrv: mvrvSnapshot,
            sma200w: sma200wSnapshot,
            supplyProfit: supplyProfitSnapshot,
            supplyLoss: supplyLossSnapshot
          },
          supplyTrend,
          staleDataWarnings: []
        },
        { thresholds: profile }
      );

      distributions.marketPosition[dayDecision.marketPosition] += 1;
      distributions.buyBias[dayDecision.buyBias] += 1;
      distributions.holdBias[dayDecision.holdBias] += 1;
      distributions.confidence[dayDecision.confidence] += 1;

      for (const window of BACKTEST_FORWARD_WINDOWS) {
        const targetDay = shiftUtcDays(day, window);
        const targetClose = closeByDay.get(targetDay);
        if (typeof targetClose !== "number" || close === 0) {
          continue;
        }
        const forwardReturnPct = ((targetClose - close) / close) * 100;
        forwardReturnsMap.get(window)?.push(forwardReturnPct);
      }
    }

    if (missingMvrvDays > 0) {
      warnings.add(`MVRV missing on ${missingMvrvDays} day(s).`);
    }
    if (missingSmaDays > 0) {
      warnings.add(`SMA200W missing on ${missingSmaDays} day(s), usually due to 1400-day warmup.`);
    }
    if (missingSupplyDays > 0) {
      warnings.add(`SUPPLY core missing on ${missingSupplyDays} day(s).`);
    }

    const coverageRatio = evaluatedDays === 0 ? 0 : fullCoreDays / evaluatedDays;

    return {
      asset,
      profile: profile.id,
      generatedAt: nowDate.toISOString(),
      from: range.from,
      to: range.to,
      totalDays: evaluationDays.length,
      evaluatedDays,
      fullCoreDays,
      coverageRatio,
      missingCoreDays: evaluatedDays - fullCoreDays,
      warnings: [...warnings],
      distributions,
      forwardReturns: this.buildForwardReturnStats(forwardReturnsMap),
      maxDrawdownPct
    };
  }

  private async getBaseMetrics(asset: AssetId, options: QueryOptions): Promise<BaseMetricsResult> {
    assertSupportedAsset(asset);

    const nowDate = this.now();
    const timestamp = nowDate.toISOString();
    const staleDataWarnings = new Set<string>();

    const priceAth = await this.loadPriceAth(asset, nowDate, staleDataWarnings, options);
    const mvrv = await this.loadMvrv(asset, nowDate, staleDataWarnings, options);
    const sma200w = await this.loadSma200w(asset, nowDate, staleDataWarnings, options);
    const supply = await this.loadSupplyMetrics(asset, nowDate, staleDataWarnings, options);

    const drawdown = this.buildDrawdown(asset, timestamp, priceAth.price, priceAth.ath);
    this.recordMetricWarnings(drawdown, staleDataWarnings);

    return {
      timestamp,
      price: priceAth.price,
      ath: priceAth.ath,
      drawdown,
      mvrv,
      sma200w,
      supplyProfit: supply?.supplyProfit,
      supplyLoss: supply?.supplyLoss,
      supplyTrend: supply?.supplyTrend,
      staleDataWarnings: [...staleDataWarnings]
    };
  }

  private async loadPriceAth(
    asset: AssetId,
    nowDate: Date,
    warnings: Set<string>,
    options: QueryOptions
  ): Promise<{ price: MetricSnapshot; ath: MetricSnapshot }> {
    const cacheKey = `${asset.toLowerCase()}:coingecko:price-ath`;

    try {
      const payload = await this.deps.priceAthProvider.fetchPriceAth(asset);
      await this.deps.cache.write(cacheKey, payload);

      const price = this.toMetricSnapshot({
        asset,
        metric: "PRICE",
        point: payload.price,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.priceHours,
        fromCache: false,
        cachePenalty: false,
        nowDate
      });
      const ath = this.toMetricSnapshot({
        asset,
        metric: "ATH",
        point: payload.ath,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.athHours,
        fromCache: false,
        cachePenalty: false,
        nowDate
      });

      this.recordMetricWarnings(price, warnings);
      this.recordMetricWarnings(ath, warnings);

      return { price, ath };
    } catch (error) {
      if (options.forceRefresh) {
        throw new Error(`Price/ATH unavailable under forceRefresh mode: ${String(error)}`);
      }

      const cached = await this.deps.cache.read<{
        price: ProviderMetricPoint;
        ath: ProviderMetricPoint;
      }>(cacheKey);

      if (!cached) {
        throw new Error("Price/ATH unavailable and no cache is available");
      }

      warnings.add("Price/ATH provider failed, using cache fallback.");

      const price = this.toMetricSnapshot({
        asset,
        metric: "PRICE",
        point: cached.value.price,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.priceHours,
        fromCache: true,
        cachePenalty: true,
        nowDate
      });
      const ath = this.toMetricSnapshot({
        asset,
        metric: "ATH",
        point: cached.value.ath,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.athHours,
        fromCache: true,
        cachePenalty: true,
        nowDate
      });

      this.recordMetricWarnings(price, warnings);
      this.recordMetricWarnings(ath, warnings);

      return { price, ath };
    }
  }

  private async loadMvrv(
    asset: AssetId,
    nowDate: Date,
    warnings: Set<string>,
    options: QueryOptions
  ): Promise<MetricSnapshot | undefined> {
    const cacheKey = `${asset.toLowerCase()}:bgeometrics:mvrv`;
    const stateKey = mvrvStateKey(asset);
    const cached = options.forceRefresh ? null : await this.deps.cache.read<ProviderMetricPoint>(cacheKey);
    const cachedAgeHours = cached
      ? freshnessHours(nowDate, cached.cachedAt)
      : Number.POSITIVE_INFINITY;

    if (
      cached &&
      !options.forceRefresh &&
      cachedAgeHours <= this.freshness.mvrvCacheFirstHours
    ) {
      return this.toMetricSnapshot({
        asset,
        metric: "MVRV",
        point: cached.value,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.mvrvHours,
        maxFreshnessHours: this.freshness.mvrvMaxHours,
        fromCache: true,
        cachePenalty: false,
        nowDate
      });
    }

    const retryState = options.forceRefresh
      ? null
      : await this.deps.cache.read<ProviderRetryState>(stateKey);

    if (
      retryState?.value.nextRetryAt &&
      !options.forceRefresh &&
      new Date(retryState.value.nextRetryAt).getTime() > nowDate.getTime()
    ) {
      if (cached) {
        warnings.add(
          `MVRV remote fetch is in cooldown until ${retryState.value.nextRetryAt}, using cache.`
        );

        const cachedMetric = this.toMetricSnapshot({
          asset,
          metric: "MVRV",
          point: cached.value,
          fetchedAt: nowDate.toISOString(),
          staleThresholdHours: this.freshness.mvrvHours,
          maxFreshnessHours: this.freshness.mvrvMaxHours,
          fromCache: true,
          cachePenalty: true,
          nowDate
        });
        this.recordMetricWarnings(cachedMetric, warnings);
        return cachedMetric;
      }

      warnings.add(
        `MVRV remote fetch is in cooldown until ${retryState.value.nextRetryAt}, and no cache is available.`
      );
      return undefined;
    }

    try {
      const payload = await this.deps.mvrvProvider.fetchMvrv(asset);
      await this.deps.cache.write(cacheKey, payload);
      await this.deps.cache.write<ProviderRetryState>(stateKey, {});

      const metric = this.toMetricSnapshot({
        asset,
        metric: "MVRV",
        point: payload,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.mvrvHours,
        maxFreshnessHours: this.freshness.mvrvMaxHours,
        fromCache: false,
        cachePenalty: false,
        nowDate
      });

      this.recordMetricWarnings(metric, warnings);
      return metric;
    } catch (error) {
      if (isRateLimitError(error)) {
        const nextRetryAt = new Date(nowDate.getTime() + 2 * 60 * 60 * 1000).toISOString();
        await this.deps.cache.write<ProviderRetryState>(stateKey, {
          nextRetryAt,
          lastFailureReason: error instanceof Error ? error.message : String(error)
        });
      }

      if (options.forceRefresh) {
        warnings.add("MVRV unavailable under forceRefresh mode.");
        return undefined;
      }

      if (!cached) {
        warnings.add("MVRV unavailable and no cache is available.");
        return undefined;
      }

      warnings.add("MVRV provider failed, using cache fallback.");

      const metric = this.toMetricSnapshot({
        asset,
        metric: "MVRV",
        point: cached.value,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.mvrvHours,
        maxFreshnessHours: this.freshness.mvrvMaxHours,
        fromCache: true,
        cachePenalty: true,
        nowDate
      });

      this.recordMetricWarnings(metric, warnings);
      return metric;
    }
  }

  private async loadSma200w(
    asset: AssetId,
    nowDate: Date,
    warnings: Set<string>,
    options: QueryOptions
  ): Promise<MetricSnapshot | undefined> {
    const cacheKey = `${asset.toLowerCase()}:coingecko:sma200w`;
    const cached = options.forceRefresh ? null : await this.deps.cache.read<ProviderMetricPoint>(cacheKey);
    const cachedAgeHours = cached
      ? freshnessHours(nowDate, cached.cachedAt)
      : Number.POSITIVE_INFINITY;

    if (
      cached &&
      !options.forceRefresh &&
      cachedAgeHours <= this.freshness.sma200wCacheFirstHours
    ) {
      return this.toMetricSnapshot({
        asset,
        metric: "SMA200W",
        point: cached.value,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.sma200wHours,
        fromCache: true,
        cachePenalty: false,
        nowDate
      });
    }

    try {
      const payload = await this.deps.priceAthProvider.fetchSma200w(asset);
      await this.deps.cache.write(cacheKey, payload);

      const metric = this.toMetricSnapshot({
        asset,
        metric: "SMA200W",
        point: payload,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.sma200wHours,
        fromCache: false,
        cachePenalty: false,
        nowDate
      });
      this.recordMetricWarnings(metric, warnings);
      return metric;
    } catch {
      if (options.forceRefresh) {
        warnings.add("SMA200W unavailable under forceRefresh mode.");
        return undefined;
      }

      if (!cached) {
        warnings.add("SMA200W unavailable and no cache is available.");
        return undefined;
      }

      warnings.add("SMA200W provider failed, using cache fallback.");

      const metric = this.toMetricSnapshot({
        asset,
        metric: "SMA200W",
        point: cached.value,
        fetchedAt: nowDate.toISOString(),
        staleThresholdHours: this.freshness.sma200wHours,
        fromCache: true,
        cachePenalty: true,
        nowDate
      });
      this.recordMetricWarnings(metric, warnings);
      return metric;
    }
  }

  private async loadSupplyMetrics(
    asset: AssetId,
    nowDate: Date,
    warnings: Set<string>,
    options: QueryOptions
  ): Promise<
    | {
        supplyProfit: MetricSnapshot;
        supplyLoss: MetricSnapshot;
        supplyTrend: {
          lossShare: number;
          delta30d: number;
          windowDays: number;
          latestDay: string;
        };
      }
    | undefined
  > {
    const cacheKey = `${asset.toLowerCase()}:bgeometrics:supply`;
    const stateKey = supplyStateKey(asset);
    const cached = options.forceRefresh ? null : await this.deps.cache.read<SupplyCachePayload>(cacheKey);
    const cachedAgeHours = cached
      ? freshnessHours(nowDate, cached.cachedAt)
      : Number.POSITIVE_INFINITY;

    if (cached && !options.forceRefresh && cachedAgeHours <= this.freshness.supplyCacheFirstHours) {
      const snapshots = this.toSupplySnapshots({
        asset,
        payload: cached.value,
        fetchedAt: nowDate.toISOString(),
        fromCache: true,
        cachePenalty: false,
        nowDate
      });
      this.recordMetricWarnings(snapshots.supplyProfit, warnings);
      this.recordMetricWarnings(snapshots.supplyLoss, warnings);
      return snapshots;
    }

    const retryState = options.forceRefresh
      ? null
      : await this.deps.cache.read<ProviderRetryState>(stateKey);

    if (
      retryState?.value.nextRetryAt &&
      !options.forceRefresh &&
      new Date(retryState.value.nextRetryAt).getTime() > nowDate.getTime()
    ) {
      if (cached) {
        warnings.add(
          `SUPPLY remote fetch is in cooldown until ${retryState.value.nextRetryAt}, using cache.`
        );
        const snapshots = this.toSupplySnapshots({
          asset,
          payload: cached.value,
          fetchedAt: nowDate.toISOString(),
          fromCache: true,
          cachePenalty: true,
          nowDate
        });
        this.recordMetricWarnings(snapshots.supplyProfit, warnings);
        this.recordMetricWarnings(snapshots.supplyLoss, warnings);
        return snapshots;
      }

      warnings.add(
        `SUPPLY remote fetch is in cooldown until ${retryState.value.nextRetryAt}, and no cache is available.`
      );
      return undefined;
    }

    try {
      const endDay = toUtcDay(nowDate);
      const startDay = shiftUtcDays(endDay, -(this.freshness.supplyTrendWindowDays - 1));
      const series = await this.deps.mvrvProvider.fetchSupplyProfitLossSeries(asset, {
        startDay,
        endDay
      });

      const validSeries = series.filter((point) => (point.supplyProfit + point.supplyLoss) > 0);
      if (validSeries.length < 2) {
        throw new Error(`Supply series requires at least 2 valid aligned points, got ${validSeries.length}`);
      }

      const first = validSeries[0];
      const last = validSeries[validSeries.length - 1];
      const firstTotal = first.supplyProfit + first.supplyLoss;
      const lastTotal = last.supplyProfit + last.supplyLoss;

      if (firstTotal <= 0 || lastTotal <= 0) {
        throw new Error("Supply series contains invalid total supply values");
      }

      const payload: SupplyCachePayload = {
        supplyProfit: {
          value: last.supplyProfit,
          effectiveAt: last.effectiveAt,
          source: last.source
        },
        supplyLoss: {
          value: last.supplyLoss,
          effectiveAt: last.effectiveAt,
          source: last.source
        },
        lossShare: last.supplyLoss / lastTotal,
        delta30d: (last.supplyLoss / lastTotal) - (first.supplyLoss / firstTotal),
        windowDays: validSeries.length,
        latestDay: last.day
      };

      await this.deps.cache.write(cacheKey, payload);
      await this.deps.cache.write<ProviderRetryState>(stateKey, {});

      const snapshots = this.toSupplySnapshots({
        asset,
        payload,
        fetchedAt: nowDate.toISOString(),
        fromCache: false,
        cachePenalty: false,
        nowDate
      });
      this.recordMetricWarnings(snapshots.supplyProfit, warnings);
      this.recordMetricWarnings(snapshots.supplyLoss, warnings);
      return snapshots;
    } catch (error) {
      if (isRateLimitError(error)) {
        const nextRetryAt = new Date(nowDate.getTime() + 2 * 60 * 60 * 1000).toISOString();
        await this.deps.cache.write<ProviderRetryState>(stateKey, {
          nextRetryAt,
          lastFailureReason: error instanceof Error ? error.message : String(error)
        });
      }

      if (options.forceRefresh) {
        warnings.add("SUPPLY unavailable under forceRefresh mode.");
        return undefined;
      }

      if (!cached) {
        warnings.add("SUPPLY unavailable and no cache is available.");
        return undefined;
      }

      warnings.add("SUPPLY provider failed, using cache fallback.");
      const snapshots = this.toSupplySnapshots({
        asset,
        payload: cached.value,
        fetchedAt: nowDate.toISOString(),
        fromCache: true,
        cachePenalty: true,
        nowDate
      });
      this.recordMetricWarnings(snapshots.supplyProfit, warnings);
      this.recordMetricWarnings(snapshots.supplyLoss, warnings);
      return snapshots;
    }
  }

  private sortDailyCloseSeries(points: DailyClosePoint[]): DailyClosePoint[] {
    const deduped = new Map<string, DailyClosePoint>();
    for (const point of points) {
      deduped.set(point.day, point);
    }
    return [...deduped.values()].sort((left, right) => left.day.localeCompare(right.day));
  }

  private sortSupplySeries(points: SupplyProfitLossSeriesPoint[]): SupplyProfitLossSeriesPoint[] {
    const deduped = new Map<string, SupplyProfitLossSeriesPoint>();
    for (const point of points) {
      deduped.set(point.day, point);
    }
    return [...deduped.values()].sort((left, right) => left.day.localeCompare(right.day));
  }

  private createBacktestMetricSnapshot(args: {
    asset: AssetId;
    metric: MetricName;
    value: number;
    day: string;
    source: string;
    fetchedAt: string;
  }): MetricSnapshot {
    return {
      metric: args.metric,
      asset: args.asset,
      value: args.value,
      source: args.source,
      fetchedAt: args.fetchedAt,
      effectiveAt: `${args.day}T00:00:00.000Z`,
      freshnessHours: 0,
      stale: false,
      confidence: "high",
      fromCache: false
    };
  }

  private createBacktestDistributions(): BacktestDistributions {
    return {
      marketPosition: {
        高位区: 0,
        中性区: 0,
        中性偏低区: 0,
        低估观察区: 0,
        底部构建区: 0
      },
      buyBias: {
        不建议买入: 0,
        可以开始观察: 0,
        可考虑小仓位试探: 0,
        可考虑分批布局: 0
      },
      holdBias: {
        继续持有: 0,
        谨慎持有: 0,
        暂不建议卖出: 0
      },
      confidence: {
        high: 0,
        medium: 0,
        low: 0
      }
    };
  }

  private buildSupplyTrendFromWindow(window: SupplyProfitLossSeriesPoint[]): {
    lossShare: number;
    delta30d: number;
    windowDays: number;
    latestDay: string;
  } {
    const first = window[0];
    const last = window[window.length - 1];
    const firstTotal = first.supplyProfit + first.supplyLoss;
    const lastTotal = last.supplyProfit + last.supplyLoss;

    return {
      lossShare: lastTotal <= 0 ? 0 : last.supplyLoss / lastTotal,
      delta30d: firstTotal <= 0 || lastTotal <= 0
        ? 0
        : (last.supplyLoss / lastTotal) - (first.supplyLoss / firstTotal),
      windowDays: window.length,
      latestDay: last.day
    };
  }

  private buildForwardReturnStats(
    forwardReturnsMap: Map<30 | 90 | 180, number[]>
  ): BacktestForwardReturnStats[] {
    return BACKTEST_FORWARD_WINDOWS.map((windowDays) => {
      const values = forwardReturnsMap.get(windowDays) ?? [];
      const sum = values.reduce((acc, value) => acc + value, 0);
      const samples = values.length;
      const positiveCount = values.filter((value) => value > 0).length;

      return {
        windowDays,
        samples,
        avgReturnPct: samples === 0 ? 0 : sum / samples,
        medianReturnPct: samples === 0 ? 0 : median(values),
        positiveRate: samples === 0 ? 0 : positiveCount / samples,
        minReturnPct: samples === 0 ? 0 : Math.min(...values),
        maxReturnPct: samples === 0 ? 0 : Math.max(...values)
      };
    });
  }

  private buildDrawdown(
    asset: AssetId,
    timestamp: string,
    price: MetricSnapshot,
    ath: MetricSnapshot
  ): MetricSnapshot {
    const value = ath.value === 0 ? 0 : ((price.value - ath.value) / ath.value) * 100;

    return {
      metric: "DRAWDOWN",
      asset,
      value,
      source: "derived:coingecko",
      fetchedAt: timestamp,
      effectiveAt: price.effectiveAt,
      freshnessHours: Math.max(price.freshnessHours, ath.freshnessHours),
      stale: price.stale || ath.stale,
      confidence: minConfidence(price.confidence, ath.confidence),
      fromCache: price.fromCache || ath.fromCache
    };
  }

  private toMetricSnapshot(args: {
    asset: AssetId;
    metric: MetricName;
    point: ProviderMetricPoint;
    fetchedAt: string;
    staleThresholdHours: number;
    maxFreshnessHours?: number;
    fromCache: boolean;
    cachePenalty: boolean;
    nowDate: Date;
  }): MetricSnapshot {
    const metricFreshness = freshnessHours(args.nowDate, args.point.effectiveAt);
    const stale = metricFreshness > args.staleThresholdHours;
    const olderThanMax =
      typeof args.maxFreshnessHours === "number" && metricFreshness > args.maxFreshnessHours;

    let confidence: ConfidenceLevel = "high";

    if (stale || (args.fromCache && args.cachePenalty)) {
      confidence = "medium";
    }

    if ((stale && args.fromCache && args.cachePenalty) || olderThanMax) {
      confidence = "low";
    }

    return {
      metric: args.metric,
      asset: args.asset,
      value: args.point.value,
      source: args.point.source,
      fetchedAt: args.fetchedAt,
      effectiveAt: args.point.effectiveAt,
      freshnessHours: metricFreshness,
      stale,
      confidence,
      fromCache: args.fromCache
    };
  }

  private toSupplySnapshots(args: {
    asset: AssetId;
    payload: SupplyCachePayload;
    fetchedAt: string;
    fromCache: boolean;
    cachePenalty: boolean;
    nowDate: Date;
  }): {
    supplyProfit: MetricSnapshot;
    supplyLoss: MetricSnapshot;
    supplyTrend: {
      lossShare: number;
      delta30d: number;
      windowDays: number;
      latestDay: string;
    };
  } {
    const supplyProfit = this.toMetricSnapshot({
      asset: args.asset,
      metric: "SUPPLYPROFIT",
      point: args.payload.supplyProfit,
      fetchedAt: args.fetchedAt,
      staleThresholdHours: this.freshness.supplyHours,
      maxFreshnessHours: this.freshness.supplyMaxHours,
      fromCache: args.fromCache,
      cachePenalty: args.cachePenalty,
      nowDate: args.nowDate
    });
    const supplyLoss = this.toMetricSnapshot({
      asset: args.asset,
      metric: "SUPPLYLOSS",
      point: args.payload.supplyLoss,
      fetchedAt: args.fetchedAt,
      staleThresholdHours: this.freshness.supplyHours,
      maxFreshnessHours: this.freshness.supplyMaxHours,
      fromCache: args.fromCache,
      cachePenalty: args.cachePenalty,
      nowDate: args.nowDate
    });

    return {
      supplyProfit,
      supplyLoss,
      supplyTrend: {
        lossShare: args.payload.lossShare,
        delta30d: args.payload.delta30d,
        windowDays: args.payload.windowDays,
        latestDay: args.payload.latestDay
      }
    };
  }

  private recordMetricWarnings(metric: MetricSnapshot, warnings: Set<string>): void {
    if (metric.fromCache && metric.confidence !== "high") {
      warnings.add(`${metric.metric} is served from cache.`);
    }

    if (metric.stale) {
      warnings.add(`${metric.metric} is stale (${metric.freshnessHours.toFixed(1)}h old).`);
    }

    if (metric.metric === "MVRV" && metric.freshnessHours > this.freshness.mvrvMaxHours) {
      warnings.add("MVRV is older than 7 days and should not drive strong conclusions.");
    }

    if (
      (metric.metric === "SUPPLYPROFIT" || metric.metric === "SUPPLYLOSS") &&
      metric.freshnessHours > this.freshness.supplyMaxHours
    ) {
      warnings.add("SUPPLY data is older than 7 days and should not drive strong conclusions.");
    }
  }

  private applyCooldownState(
    check: ProviderHealth,
    retryState: { cachedAt: string; value: ProviderRetryState } | null,
    nowDate: Date
  ): ProviderHealth {
    const nextRetryAt = retryState?.value.nextRetryAt;
    if (!nextRetryAt) {
      return check;
    }

    const retryAtMs = new Date(nextRetryAt).getTime();
    if (!Number.isFinite(retryAtMs) || retryAtMs <= nowDate.getTime()) {
      return check;
    }

    const cooldownMessage = `cooldown until ${nextRetryAt}`;
    const message = check.message ? `${check.message}; ${cooldownMessage}` : cooldownMessage;

    return {
      ...check,
      status: check.status === "down" ? "down" : "degraded",
      message
    };
  }
}
