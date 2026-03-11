import type {
  AnalysisSignal,
  ConfidenceLevel,
  DecisionInput,
  DecisionOutput,
  MarketPosition,
  BuyBias,
  HoldBias
} from "./types";

function downgradeConfidence(level: ConfidenceLevel): ConfidenceLevel {
  if (level === "high") {
    return "medium";
  }

  return "low";
}

function addSignal(
  target: AnalysisSignal[],
  metric: AnalysisSignal["metric"],
  message: string,
  severity: AnalysisSignal["severity"] = "info"
): void {
  target.push({ metric, message, severity });
}

function decideMarketPosition(mvrv: number | undefined, drawdown: number): MarketPosition {
  if (mvrv === undefined) {
    return drawdown <= -60 ? "中性偏低区" : "中性区";
  }

  if (mvrv > 2.0) {
    return "高位区";
  }

  if (mvrv >= 1.2) {
    return "中性区";
  }

  if (mvrv >= 1.0) {
    return drawdown <= -60 ? "低估观察区" : "中性偏低区";
  }

  return drawdown <= -60 ? "低估观察区" : "中性偏低区";
}

function decideBuyBias(mvrv: number | undefined, drawdown: number): BuyBias {
  if (mvrv === undefined) {
    return "可以开始观察";
  }

  if (mvrv > 2.0) {
    return "不建议买入";
  }

  if (mvrv >= 1.2) {
    return "可以开始观察";
  }

  if (drawdown <= -60) {
    return "可考虑小仓位试探";
  }

  return "可以开始观察";
}

function decideHoldBias(mvrv: number | undefined, drawdown: number): HoldBias {
  if (mvrv === undefined) {
    return "继续持有";
  }

  if (mvrv > 2.5) {
    return "谨慎持有";
  }

  if (mvrv < 1.0 && drawdown <= -60) {
    return "暂不建议卖出";
  }

  return "继续持有";
}

export function evaluateV01Decision(input: DecisionInput): DecisionOutput {
  const supportingSignals: AnalysisSignal[] = [];
  const contradictingSignals: AnalysisSignal[] = [];
  const { drawdown, mvrv, price, ath } = input.metrics;

  let confidence: ConfidenceLevel = "high";

  if (price.stale || ath.stale || drawdown.stale) {
    confidence = downgradeConfidence(confidence);
  }

  if (input.staleDataWarnings.length > 0) {
    confidence = downgradeConfidence(confidence);
  }

  const mvrvValue = mvrv?.value;

  if (mvrv === undefined) {
    confidence = "low";
    addSignal(contradictingSignals, "mvrv", "MVRV 数据不可用，无法形成完整核心证据。", "warning");
  } else {
    const stableMvrvValue = mvrv.value;
    const cachePenalty = mvrv.fromCache && mvrv.confidence !== "high";

    if (mvrv.stale || cachePenalty) {
      confidence = downgradeConfidence(confidence);
      addSignal(contradictingSignals, "mvrv", "MVRV 数据存在延迟或回退缓存降级。", "warning");
    }

    if (mvrv.freshnessHours > 24 * 7) {
      confidence = "low";
      addSignal(contradictingSignals, "mvrv", "MVRV 数据超过 7 天，不用于强结论。", "warning");
    }

    if (stableMvrvValue < 1.2) {
      addSignal(
        supportingSignals,
        "mvrv",
        `MVRV=${stableMvrvValue.toFixed(2)}，估值处于偏低区间。`
      );
    }

    if (stableMvrvValue > 2.0) {
      addSignal(
        contradictingSignals,
        "mvrv",
        `MVRV=${stableMvrvValue.toFixed(2)}，不支持低位结论。`,
        "warning"
      );
    }
  }

  if (drawdown.value <= -60) {
    addSignal(supportingSignals, "drawdown", `回撤 ${drawdown.value.toFixed(2)}%，处于深度回撤背景。`);
  } else if (drawdown.value > -40) {
    addSignal(contradictingSignals, "drawdown", `回撤 ${drawdown.value.toFixed(2)}%，低位背景证据有限。`, "warning");
  }

  const marketPosition = decideMarketPosition(mvrvValue, drawdown.value);
  const buyBias = decideBuyBias(mvrvValue, drawdown.value);
  const holdBias = decideHoldBias(mvrvValue, drawdown.value);

  const summary = `市场位置: ${marketPosition}; 买入倾向: ${buyBias}; 持仓倾向: ${holdBias}; 置信度: ${confidence}.`;

  return {
    marketPosition,
    buyBias,
    holdBias,
    confidence,
    summary,
    supportingSignals,
    contradictingSignals,
    staleDataWarnings: input.staleDataWarnings
  };
}
