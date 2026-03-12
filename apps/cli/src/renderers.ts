import type {
  AnalyzeResult,
  BacktestResult,
  MetricSnapshot,
  MetricsResult,
  ProvidersCheckResult,
  SingleMetricResult
} from "@crypto/core";

function formatMetric(metric: MetricSnapshot): string {
  const staleSuffix = metric.stale ? " (stale)" : "";
  const cacheSuffix = metric.fromCache ? " [cache]" : "";
  return `${metric.metric}: ${metric.value.toFixed(4)} | confidence=${metric.confidence}${staleSuffix}${cacheSuffix}`;
}

export function renderAnalyzeText(result: AnalyzeResult): string {
  const lines = [
    `asset: ${result.asset}`,
    `timestamp: ${result.timestamp}`,
    `marketPosition: ${result.marketPosition}`,
    `buyBias: ${result.buyBias}`,
    `holdBias: ${result.holdBias}`,
    `confidence: ${result.confidence}`,
    `summary: ${result.summary}`,
    "metrics:"
  ];

  for (const metric of result.metrics) {
    lines.push(`  - ${formatMetric(metric)}`);
  }

  if (result.supportingSignals.length > 0) {
    lines.push("supportingSignals:");
    for (const signal of result.supportingSignals) {
      lines.push(`  - [${signal.metric}] ${signal.message}`);
    }
  }

  if (result.contradictingSignals.length > 0) {
    lines.push("contradictingSignals:");
    for (const signal of result.contradictingSignals) {
      lines.push(`  - [${signal.metric}] ${signal.message}`);
    }
  }

  if (result.staleDataWarnings.length > 0) {
    lines.push("staleDataWarnings:");
    for (const warning of result.staleDataWarnings) {
      lines.push(`  - ${warning}`);
    }
  }

  return lines.join("\n");
}

export function renderMetricsText(result: MetricsResult): string {
  const lines = [`asset: ${result.asset}`, `timestamp: ${result.timestamp}`, "metrics:"];

  for (const metric of result.metrics) {
    lines.push(`  - ${formatMetric(metric)}`);
  }

  if (result.staleDataWarnings.length > 0) {
    lines.push("staleDataWarnings:");
    for (const warning of result.staleDataWarnings) {
      lines.push(`  - ${warning}`);
    }
  }

  return lines.join("\n");
}

export function renderSingleMetricText(result: SingleMetricResult): string {
  const lines = [
    `asset: ${result.asset}`,
    `timestamp: ${result.timestamp}`,
    `metric: ${formatMetric(result.metric)}`
  ];

  if (result.staleDataWarnings.length > 0) {
    lines.push("staleDataWarnings:");
    for (const warning of result.staleDataWarnings) {
      lines.push(`  - ${warning}`);
    }
  }

  return lines.join("\n");
}

export function renderProvidersCheckText(result: ProvidersCheckResult): string {
  const lines = [`timestamp: ${result.timestamp}`, "providers:"];

  for (const check of result.checks) {
    const details = check.message ? ` | ${check.message}` : "";
    lines.push(
      `  - ${check.provider}/${check.metric}: ${check.status} (${check.latencyMs}ms)${details}`
    );
  }

  return lines.join("\n");
}

export function renderBacktestText(result: BacktestResult): string {
  const lines = [
    `asset: ${result.asset}`,
    `profile: ${result.profile}`,
    `range: ${result.from} -> ${result.to}`,
    `generatedAt: ${result.generatedAt}`,
    `coverage: ${(result.coverageRatio * 100).toFixed(2)}% (${result.fullCoreDays}/${result.evaluatedDays})`,
    `missingCoreDays: ${result.missingCoreDays}`,
    `maxDrawdownPct: ${result.maxDrawdownPct.toFixed(2)}%`,
    "distributions:",
    `  marketPosition: ${JSON.stringify(result.distributions.marketPosition)}`,
    `  buyBias: ${JSON.stringify(result.distributions.buyBias)}`,
    `  holdBias: ${JSON.stringify(result.distributions.holdBias)}`,
    `  confidence: ${JSON.stringify(result.distributions.confidence)}`,
    "forwardReturns:"
  ];

  for (const item of result.forwardReturns) {
    lines.push(
      `  - ${item.windowDays}d: samples=${item.samples}, avg=${item.avgReturnPct.toFixed(2)}%, median=${item.medianReturnPct.toFixed(2)}%, positiveRate=${(item.positiveRate * 100).toFixed(2)}%, min=${item.minReturnPct.toFixed(2)}%, max=${item.maxReturnPct.toFixed(2)}%`
    );
  }

  if (result.warnings.length > 0) {
    lines.push("warnings:");
    for (const warning of result.warnings) {
      lines.push(`  - ${warning}`);
    }
  }

  return lines.join("\n");
}
