import { Command, CommanderError } from "commander";
import {
  analyze as coreAnalyze,
  getMetric as coreGetMetric,
  getMetrics as coreGetMetrics,
  providersCheck as coreProvidersCheck,
  type AnalyzeResult,
  type AssetId,
  type MetricName,
  type MetricsResult,
  type ProvidersCheckResult,
  type SingleMetricResult
} from "@crypto/core";

import {
  renderAnalyzeText,
  renderMetricsText,
  renderProvidersCheckText,
  renderSingleMetricText
} from "./renderers";

export interface CliServices {
  analyze: (asset: AssetId) => Promise<AnalyzeResult>;
  getMetrics: (asset: AssetId) => Promise<MetricsResult>;
  getMetric: (asset: AssetId, metricName: MetricName) => Promise<SingleMetricResult>;
  providersCheck: () => Promise<ProvidersCheckResult>;
}

export interface CliIO {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const defaultServices: CliServices = {
  analyze: coreAnalyze,
  getMetrics: coreGetMetrics,
  getMetric: coreGetMetric,
  providersCheck: coreProvidersCheck
};

function normalizeAsset(value: string): AssetId {
  const asset = value.toUpperCase();
  if (asset !== "BTC") {
    throw new Error(`Unsupported asset: ${value}. MVP0.3 only supports BTC.`);
  }
  return asset;
}

function normalizeMetric(value: string): MetricName {
  const metric = value.trim().toLowerCase();
  const aliases: Record<string, MetricName> = {
    price: "PRICE",
    ath: "ATH",
    drawdown: "DRAWDOWN",
    mvrv: "MVRV",
    sma200w: "SMA200W",
    ma200w: "SMA200W",
    "200wma": "SMA200W",
    supplyprofit: "SUPPLYPROFIT",
    "supply-profit": "SUPPLYPROFIT",
    "supply-in-profit": "SUPPLYPROFIT",
    sip: "SUPPLYPROFIT",
    supplyloss: "SUPPLYLOSS",
    "supply-loss": "SUPPLYLOSS",
    "supply-in-loss": "SUPPLYLOSS",
    sil: "SUPPLYLOSS"
  };

  const normalized = aliases[metric];
  if (!normalized) {
    throw new Error(`Unsupported metric: ${value}`);
  }

  return normalized;
}

function printOutput(io: CliIO, payload: unknown, asJson: boolean, renderText: () => string): void {
  if (asJson) {
    io.stdout(JSON.stringify(payload, null, 2));
    return;
  }

  io.stdout(renderText());
}

export async function runCli(
  argv: string[],
  io: CliIO = {
    stdout: (line) => process.stdout.write(`${line}\n`),
    stderr: (line) => process.stderr.write(`${line}\n`)
  },
  services: CliServices = defaultServices
): Promise<number> {
  const program = new Command();

  program
    .name("crypto")
    .description("Crypto analysis CLI")
    .showHelpAfterError()
    .exitOverride();

  program
    .command("analyze")
    .option("--asset <asset>", "asset symbol", "BTC")
    .option("--json", "output JSON")
    .action(async (options: { asset: string; json?: boolean }) => {
      const asset = normalizeAsset(options.asset);
      const result = await services.analyze(asset);
      printOutput(io, result, Boolean(options.json), () => renderAnalyzeText(result));
    });

  program
    .command("metrics")
    .option("--asset <asset>", "asset symbol", "BTC")
    .option("--json", "output JSON")
    .action(async (options: { asset: string; json?: boolean }) => {
      const asset = normalizeAsset(options.asset);
      const result = await services.getMetrics(asset);
      printOutput(io, result, Boolean(options.json), () => renderMetricsText(result));
    });

  program
    .command("metric")
    .argument("<name>", "metric name")
    .option("--asset <asset>", "asset symbol", "BTC")
    .option("--json", "output JSON")
    .action(async (name: string, options: { asset: string; json?: boolean }) => {
      const asset = normalizeAsset(options.asset);
      const metricName = normalizeMetric(name);
      const result = await services.getMetric(asset, metricName);
      printOutput(io, result, Boolean(options.json), () => renderSingleMetricText(result));
    });

  const providersCommand = program.command("providers").description("provider utilities");

  providersCommand
    .command("check")
    .option("--json", "output JSON")
    .action(async (options: { json?: boolean }) => {
      const result = await services.providersCheck();
      printOutput(io, result, Boolean(options.json), () => renderProvidersCheckText(result));
    });

  try {
    await program.parseAsync(["node", "crypto", ...argv], { from: "node" });
    return 0;
  } catch (error) {
    if (error instanceof CommanderError) {
      io.stderr(error.message);
      return error.exitCode;
    }

    const message = error instanceof Error ? error.message : String(error);
    io.stderr(message);
    return 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exit(code);
  });
}
