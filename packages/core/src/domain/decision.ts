import type {
  AnalysisSignal,
  ConfidenceLevel,
  DecisionInput,
  DecisionOutput,
  MarketPosition,
  BuyBias,
  HoldBias,
  ThresholdProfile
} from "./types";
import { getThresholdProfile } from "./thresholdProfile";

type SupplySignalState = "supporting" | "neutral" | "contradicting" | "missing";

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

function decideMarketPosition(args: {
  mvrv: number | undefined;
  priceToSma200w: number | undefined;
  drawdown: number;
  supplyState: SupplySignalState;
  isTripleCoreResonance: boolean;
  thresholds: ThresholdProfile;
}): MarketPosition {
  const { mvrv, priceToSma200w, drawdown, supplyState, isTripleCoreResonance, thresholds } = args;
  const hasHeatSignal =
    (mvrv !== undefined && mvrv > thresholds.decision.mvrv.heat) ||
    (priceToSma200w !== undefined && priceToSma200w > thresholds.decision.priceToSma200w.heat) ||
    supplyState === "contradicting";
  const hasLowValuationDualCore =
    mvrv !== undefined &&
    priceToSma200w !== undefined &&
    mvrv < thresholds.decision.mvrv.lowValuation &&
    priceToSma200w < thresholds.decision.priceToSma200w.lowValuation;

  if (hasHeatSignal) {
    return "高位区";
  }

  if (isTripleCoreResonance) {
    return "底部构建区";
  }

  if (hasLowValuationDualCore && drawdown <= thresholds.decision.drawdown.deep) {
    return "低估观察区";
  }

  if (mvrv !== undefined && priceToSma200w !== undefined) {
    if (
      mvrv < thresholds.decision.mvrv.lowValuationObservation &&
      priceToSma200w < thresholds.decision.priceToSma200w.lowValuationObservation
    ) {
      return "中性偏低区";
    }

    return "中性区";
  }

  if (mvrv === undefined && priceToSma200w === undefined) {
    return drawdown <= thresholds.decision.drawdown.deep ? "中性偏低区" : "中性区";
  }

  return drawdown <= thresholds.decision.drawdown.deep ? "中性偏低区" : "中性区";
}

function decideBuyBias(args: {
  mvrv: number | undefined;
  priceToSma200w: number | undefined;
  drawdown: number;
  supplyState: SupplySignalState;
  isTripleCoreResonance: boolean;
  thresholds: ThresholdProfile;
}): BuyBias {
  const { mvrv, priceToSma200w, drawdown, supplyState, isTripleCoreResonance, thresholds } = args;
  const hasHeatSignal =
    (mvrv !== undefined && mvrv > thresholds.decision.mvrv.heat) ||
    (priceToSma200w !== undefined && priceToSma200w > thresholds.decision.priceToSma200w.heat) ||
    supplyState === "contradicting";

  if (hasHeatSignal) {
    return "不建议买入";
  }

  if (isTripleCoreResonance) {
    return "可考虑分批布局";
  }

  if (
    mvrv !== undefined &&
    priceToSma200w !== undefined &&
    mvrv < thresholds.decision.mvrv.lowValuation &&
    priceToSma200w < thresholds.decision.priceToSma200w.lowValuation &&
    drawdown <= thresholds.decision.drawdown.deep
  ) {
    return "可考虑小仓位试探";
  }

  return "可以开始观察";
}

function decideHoldBias(args: {
  mvrv: number | undefined;
  priceToSma200w: number | undefined;
  drawdown: number;
  supplyState: SupplySignalState;
  isTripleCoreResonance: boolean;
  thresholds: ThresholdProfile;
}): HoldBias {
  const { mvrv, priceToSma200w, drawdown, supplyState, isTripleCoreResonance, thresholds } = args;
  if (
    (mvrv !== undefined && mvrv > thresholds.decision.mvrv.holdCaution) ||
    (priceToSma200w !== undefined && priceToSma200w > thresholds.decision.priceToSma200w.holdCaution)
  ) {
    return "谨慎持有";
  }

  if (supplyState === "contradicting") {
    return "谨慎持有";
  }

  if (
    isTripleCoreResonance ||
    (mvrv !== undefined &&
      priceToSma200w !== undefined &&
      mvrv < thresholds.decision.mvrv.lowValuation &&
      priceToSma200w < thresholds.decision.priceToSma200w.lowValuation &&
      drawdown <= thresholds.decision.drawdown.deep)
  ) {
    return "暂不建议卖出";
  }

  return "继续持有";
}

export function evaluateDecision(
  input: DecisionInput,
  options: { thresholds?: ThresholdProfile } = {}
): DecisionOutput {
  const thresholds = options.thresholds ?? getThresholdProfile("v0.3");
  const supportingSignals: AnalysisSignal[] = [];
  const contradictingSignals: AnalysisSignal[] = [];
  const { drawdown, mvrv, sma200w, supplyProfit, supplyLoss, price, ath } = input.metrics;
  const supplyTrend = input.supplyTrend;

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
    addSignal(contradictingSignals, "MVRV", "MVRV 数据不可用，三核心证据不完整。", "warning");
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

    if (mvrvValue !== undefined && mvrvValue < thresholds.decision.mvrv.lowValuationObservation) {
      addSignal(supportingSignals, "MVRV", `MVRV=${mvrvValue.toFixed(2)}，估值处于偏低区间。`);
    }

    if (mvrvValue !== undefined && mvrvValue > thresholds.decision.mvrv.heat) {
      addSignal(contradictingSignals, "MVRV", `MVRV=${mvrvValue.toFixed(2)}，不支持低位结论。`, "warning");
    }
  }

  if (sma200w === undefined) {
    addSignal(contradictingSignals, "SMA200W", "SMA200W 数据不可用，三核心证据不完整。", "warning");
  } else {
    const cachePenalty = sma200w.fromCache && sma200w.confidence !== "high";

    if (sma200w.stale || cachePenalty) {
      confidence = downgradeConfidence(confidence);
      addSignal(contradictingSignals, "SMA200W", "SMA200W 数据存在延迟或回退缓存降级。", "warning");
    }

    if (priceToSma200w !== undefined && priceToSma200w < thresholds.decision.priceToSma200w.lowValuation) {
      addSignal(
        supportingSignals,
        "SMA200W",
        `Price/SMA200W=${priceToSma200w.toFixed(2)}，价格处于 200 周均线下方偏低区。`
      );
    }

    if (priceToSma200w !== undefined && priceToSma200w > thresholds.decision.priceToSma200w.heat) {
      addSignal(
        contradictingSignals,
        "SMA200W",
        `Price/SMA200W=${priceToSma200w.toFixed(2)}，价格偏离 200 周均线较高。`,
        "warning"
      );
    }
  }

  let supplyState: SupplySignalState = "missing";
  const hasSupplyCore = supplyProfit !== undefined && supplyLoss !== undefined && supplyTrend !== undefined;

  if (!hasSupplyCore) {
    addSignal(contradictingSignals, "SUPPLYLOSS", "Supply in Profit/Loss 数据不可用，三核心证据不完整。", "warning");
  } else {
    const cachePenalty =
      (supplyProfit.fromCache || supplyLoss.fromCache) &&
      (supplyProfit.confidence !== "high" || supplyLoss.confidence !== "high");

    if (supplyProfit.stale || supplyLoss.stale || cachePenalty) {
      confidence = downgradeConfidence(confidence);
      addSignal(contradictingSignals, "SUPPLYLOSS", "Supply in Profit/Loss 数据存在延迟或回退缓存降级。", "warning");
    }

    if (supplyProfit.freshnessHours > 24 * 7 || supplyLoss.freshnessHours > 24 * 7) {
      confidence = "low";
      addSignal(contradictingSignals, "SUPPLYLOSS", "Supply in Profit/Loss 数据超过 7 天，不用于强结论。", "warning");
    }

    if (
      supplyTrend.lossShare >= thresholds.decision.supply.supportLossShare &&
      supplyTrend.delta30d >= thresholds.decision.supply.supportDelta30d
    ) {
      supplyState = "supporting";
      addSignal(
        supportingSignals,
        "SUPPLYLOSS",
        `LossShare=${(supplyTrend.lossShare * 100).toFixed(2)}%，30d变化=${(supplyTrend.delta30d * 100).toFixed(2)}pp，支持悲观/投降结构。`
      );
    } else if (
      supplyTrend.lossShare <= thresholds.decision.supply.contradictLossShare &&
      supplyTrend.delta30d <= thresholds.decision.supply.contradictDelta30d
    ) {
      supplyState = "contradicting";
      addSignal(
        contradictingSignals,
        "SUPPLYLOSS",
        `LossShare=${(supplyTrend.lossShare * 100).toFixed(2)}%，30d变化=${(supplyTrend.delta30d * 100).toFixed(2)}pp，不支持底部叙事。`,
        "warning"
      );
    } else {
      supplyState = "neutral";
    }
  }

  const coreMissingCount =
    Number(mvrv === undefined) +
    Number(sma200w === undefined) +
    Number(!hasSupplyCore);
  if (coreMissingCount >= 2) {
    confidence = "low";
  } else if (coreMissingCount === 1 && confidence === "high") {
    confidence = "medium";
  }

  if (drawdown.value <= thresholds.decision.drawdown.deep) {
    addSignal(supportingSignals, "DRAWDOWN", `回撤 ${drawdown.value.toFixed(2)}%，处于深度回撤背景。`);
  } else if (drawdown.value > thresholds.decision.drawdown.shallow) {
    addSignal(contradictingSignals, "DRAWDOWN", `回撤 ${drawdown.value.toFixed(2)}%，低位背景证据有限。`, "warning");
  }

  const isTripleCoreResonance =
    mvrvValue !== undefined &&
    mvrvValue < thresholds.decision.mvrv.lowValuation &&
    priceToSma200w !== undefined &&
    priceToSma200w < thresholds.decision.priceToSma200w.lowValuation &&
    supplyState === "supporting" &&
    drawdown.value <= thresholds.decision.drawdown.deep;

  const marketPosition = decideMarketPosition({
    mvrv: mvrvValue,
    priceToSma200w,
    drawdown: drawdown.value,
    supplyState,
    isTripleCoreResonance,
    thresholds
  });
  const buyBias = decideBuyBias({
    mvrv: mvrvValue,
    priceToSma200w,
    drawdown: drawdown.value,
    supplyState,
    isTripleCoreResonance,
    thresholds
  });
  const holdBias = decideHoldBias({
    mvrv: mvrvValue,
    priceToSma200w,
    drawdown: drawdown.value,
    supplyState,
    isTripleCoreResonance,
    thresholds
  });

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
