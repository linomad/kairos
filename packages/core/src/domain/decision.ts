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

function decideMarketPosition(
  mvrv: number | undefined,
  priceToSma200w: number | undefined,
  drawdown: number
): MarketPosition {
  if (mvrv !== undefined && priceToSma200w !== undefined) {
    if (mvrv > 2.0 || priceToSma200w > 1.3) {
      return "高位区";
    }

    if (mvrv < 1.0 && priceToSma200w < 0.9 && drawdown <= -60) {
      return "低估观察区";
    }

    if (mvrv < 1.2 && priceToSma200w < 1.05) {
      return "中性偏低区";
    }

    return "中性区";
  }

  if (mvrv === undefined && priceToSma200w === undefined) {
    return drawdown <= -60 ? "中性偏低区" : "中性区";
  }

  if ((mvrv !== undefined && mvrv > 2.0) || (priceToSma200w !== undefined && priceToSma200w > 1.3)) {
    return "高位区";
  }

  return drawdown <= -60 ? "中性偏低区" : "中性区";
}

function decideBuyBias(
  mvrv: number | undefined,
  priceToSma200w: number | undefined,
  drawdown: number
): BuyBias {
  if ((mvrv !== undefined && mvrv > 2.0) || (priceToSma200w !== undefined && priceToSma200w > 1.3)) {
    return "不建议买入";
  }

  if (
    mvrv !== undefined &&
    priceToSma200w !== undefined &&
    mvrv < 1.0 &&
    priceToSma200w < 0.9 &&
    drawdown <= -60
  ) {
    return "可考虑小仓位试探";
  }

  return "可以开始观察";
}

function decideHoldBias(
  mvrv: number | undefined,
  priceToSma200w: number | undefined,
  drawdown: number
): HoldBias {
  if ((mvrv !== undefined && mvrv > 2.5) || (priceToSma200w !== undefined && priceToSma200w > 1.45)) {
    return "谨慎持有";
  }

  if (
    mvrv !== undefined &&
    priceToSma200w !== undefined &&
    mvrv < 1.0 &&
    priceToSma200w < 0.9 &&
    drawdown <= -60
  ) {
    return "暂不建议卖出";
  }

  return "继续持有";
}

export function evaluateV02Decision(input: DecisionInput): DecisionOutput {
  const supportingSignals: AnalysisSignal[] = [];
  const contradictingSignals: AnalysisSignal[] = [];
  const { drawdown, mvrv, sma200w, price, ath } = input.metrics;

  let confidence: ConfidenceLevel = "high";

  if (price.stale || ath.stale || drawdown.stale) {
    confidence = downgradeConfidence(confidence);
  }

  const mvrvValue = mvrv?.value;
  const priceToSma200w =
    sma200w && sma200w.value > 0
      ? price.value / sma200w.value
      : undefined;

  if (mvrv === undefined) {
    addSignal(contradictingSignals, "MVRV", "MVRV 数据不可用，双核心证据不完整。", "warning");
  } else {
    const cachePenalty = mvrv.fromCache && mvrv.confidence !== "high";

    if (mvrv.stale || cachePenalty) {
      confidence = downgradeConfidence(confidence);
      addSignal(contradictingSignals, "MVRV", "MVRV 数据存在延迟或回退缓存降级。", "warning");
    }

    if (mvrv.freshnessHours > 24 * 7) {
      confidence = "low";
      addSignal(contradictingSignals, "MVRV", "MVRV 数据超过 7 天，不用于强结论。", "warning");
    }

    if (mvrvValue !== undefined && mvrvValue < 1.2) {
      addSignal(supportingSignals, "MVRV", `MVRV=${mvrvValue.toFixed(2)}，估值处于偏低区间。`);
    }

    if (mvrvValue !== undefined && mvrvValue > 2.0) {
      addSignal(contradictingSignals, "MVRV", `MVRV=${mvrvValue.toFixed(2)}，不支持低位结论。`, "warning");
    }
  }

  if (sma200w === undefined) {
    addSignal(contradictingSignals, "SMA200W", "SMA200W 数据不可用，双核心证据不完整。", "warning");
  } else {
    const cachePenalty = sma200w.fromCache && sma200w.confidence !== "high";

    if (sma200w.stale || cachePenalty) {
      confidence = downgradeConfidence(confidence);
      addSignal(contradictingSignals, "SMA200W", "SMA200W 数据存在延迟或回退缓存降级。", "warning");
    }

    if (priceToSma200w !== undefined && priceToSma200w < 0.9) {
      addSignal(
        supportingSignals,
        "SMA200W",
        `Price/SMA200W=${priceToSma200w.toFixed(2)}，价格处于 200 周均线下方偏低区。`
      );
    }

    if (priceToSma200w !== undefined && priceToSma200w > 1.3) {
      addSignal(
        contradictingSignals,
        "SMA200W",
        `Price/SMA200W=${priceToSma200w.toFixed(2)}，价格偏离 200 周均线较高。`,
        "warning"
      );
    }
  }

  const coreMissingCount = Number(mvrv === undefined) + Number(sma200w === undefined);
  if (coreMissingCount >= 2) {
    confidence = "low";
  } else if (coreMissingCount === 1 && confidence === "high") {
    confidence = "medium";
  }

  if (drawdown.value <= -60) {
    addSignal(supportingSignals, "DRAWDOWN", `回撤 ${drawdown.value.toFixed(2)}%，处于深度回撤背景。`);
  } else if (drawdown.value > -40) {
    addSignal(contradictingSignals, "DRAWDOWN", `回撤 ${drawdown.value.toFixed(2)}%，低位背景证据有限。`, "warning");
  }

  const marketPosition = decideMarketPosition(mvrvValue, priceToSma200w, drawdown.value);
  const buyBias = decideBuyBias(mvrvValue, priceToSma200w, drawdown.value);
  const holdBias = decideHoldBias(mvrvValue, priceToSma200w, drawdown.value);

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
