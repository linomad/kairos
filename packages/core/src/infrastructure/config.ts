import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { config as loadDotenv } from "dotenv";
import { z } from "zod";

const ConfigSchema = z.object({
  cacheDir: z.string().min(1),
  requestTimeoutMs: z.number().int().positive(),
  endpoints: z.object({
    coingeckoBaseUrl: z.string().url(),
    bgeometricsBaseUrl: z.string().url(),
    binanceBaseUrl: z.string().url()
  }),
  freshness: z.object({
    mvrvCacheFirstHours: z.number().positive(),
    priceHours: z.number().positive(),
    athHours: z.number().positive(),
    mvrvHours: z.number().positive(),
    mvrvMaxHours: z.number().positive(),
    sma200wCacheFirstHours: z.number().positive(),
    sma200wHours: z.number().positive(),
    supplyCacheFirstHours: z.number().positive(),
    supplyHours: z.number().positive(),
    supplyMaxHours: z.number().positive(),
    supplyTrendWindowDays: z.number().int().min(2)
  })
});

export type AppConfig = z.infer<typeof ConfigSchema>;

const FileConfigSchema = z
  .object({
    cacheDir: z.string().min(1).optional(),
    requestTimeoutMs: z.number().int().positive().optional(),
    endpoints: z
      .object({
        coingeckoBaseUrl: z.string().url().optional(),
        bgeometricsBaseUrl: z.string().url().optional(),
        binanceBaseUrl: z.string().url().optional()
      })
      .optional(),
    freshness: z
      .object({
        priceHours: z.number().positive().optional(),
        athHours: z.number().positive().optional(),
        mvrvCacheFirstHours: z.number().positive().optional(),
        mvrvHours: z.number().positive().optional(),
        mvrvMaxHours: z.number().positive().optional(),
        sma200wCacheFirstHours: z.number().positive().optional(),
        sma200wHours: z.number().positive().optional(),
        supplyCacheFirstHours: z.number().positive().optional(),
        supplyHours: z.number().positive().optional(),
        supplyMaxHours: z.number().positive().optional(),
        supplyTrendWindowDays: z.number().int().min(2).optional()
      })
      .optional()
  })
  .strict();

function expandHomeDir(input: string): string {
  if (input.startsWith("~/")) {
    return path.join(homedir(), input.slice(2));
  }

  return input;
}

function loadFileConfig(configPath: string): z.infer<typeof FileConfigSchema> {
  if (!existsSync(configPath)) {
    return {};
  }

  const raw = readFileSync(configPath, "utf8");
  const json = JSON.parse(raw) as unknown;

  return FileConfigSchema.parse(json);
}

export function loadConfig(): AppConfig {
  loadDotenv();

  const defaultConfigPath = path.join(homedir(), ".kairos", "config.json");
  const configPath = expandHomeDir(process.env.KAIROS_CONFIG_PATH ?? defaultConfigPath);

  const fileConfig = loadFileConfig(configPath);

  const merged = {
    cacheDir: expandHomeDir(process.env.KAIROS_CACHE_DIR ?? fileConfig.cacheDir ?? path.join(homedir(), ".kairos", "cache")),
    requestTimeoutMs: Number(
      process.env.KAIROS_REQUEST_TIMEOUT_MS ?? fileConfig.requestTimeoutMs ?? 10_000
    ),
    endpoints: {
      coingeckoBaseUrl:
        process.env.KAIROS_COINGECKO_BASE_URL ??
        fileConfig.endpoints?.coingeckoBaseUrl ??
        "https://api.coingecko.com/api/v3",
      bgeometricsBaseUrl:
        process.env.KAIROS_BGEOMETRICS_BASE_URL ??
        fileConfig.endpoints?.bgeometricsBaseUrl ??
        "https://bitcoin-data.com",
      binanceBaseUrl:
        process.env.KAIROS_BINANCE_BASE_URL ??
        fileConfig.endpoints?.binanceBaseUrl ??
        "https://api.binance.com"
    },
    freshness: {
      priceHours: Number(process.env.KAIROS_PRICE_FRESH_HOURS ?? fileConfig.freshness?.priceHours ?? 1),
      athHours: Number(process.env.KAIROS_ATH_FRESH_HOURS ?? fileConfig.freshness?.athHours ?? 24 * 7),
      mvrvCacheFirstHours: Number(
        process.env.KAIROS_MVRV_CACHE_FIRST_HOURS ?? fileConfig.freshness?.mvrvCacheFirstHours ?? 24
      ),
      mvrvHours: Number(process.env.KAIROS_MVRV_FRESH_HOURS ?? fileConfig.freshness?.mvrvHours ?? 72),
      mvrvMaxHours: Number(process.env.KAIROS_MVRV_MAX_HOURS ?? fileConfig.freshness?.mvrvMaxHours ?? 24 * 7),
      sma200wCacheFirstHours: Number(
        process.env.KAIROS_SMA200W_CACHE_FIRST_HOURS ?? fileConfig.freshness?.sma200wCacheFirstHours ?? 24
      ),
      sma200wHours: Number(process.env.KAIROS_SMA200W_FRESH_HOURS ?? fileConfig.freshness?.sma200wHours ?? 48),
      supplyCacheFirstHours: Number(
        process.env.KAIROS_SUPPLY_CACHE_FIRST_HOURS ?? fileConfig.freshness?.supplyCacheFirstHours ?? 24
      ),
      supplyHours: Number(
        process.env.KAIROS_SUPPLY_FRESH_HOURS ?? fileConfig.freshness?.supplyHours ?? 72
      ),
      supplyMaxHours: Number(
        process.env.KAIROS_SUPPLY_MAX_HOURS ?? fileConfig.freshness?.supplyMaxHours ?? 24 * 7
      ),
      supplyTrendWindowDays: Number(
        process.env.KAIROS_SUPPLY_TREND_WINDOW_DAYS ?? fileConfig.freshness?.supplyTrendWindowDays ?? 30
      )
    }
  };

  return ConfigSchema.parse(merged);
}
