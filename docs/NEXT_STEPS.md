# 下一步建议（更新于 2026-03-12）

## 当前进度

1. 已完成 `MVP0.1` monorepo 落地（`apps/cli + packages/core`）。
2. 已完成 v0.2 双核心升级：`MVRV + SMA200W`。
3. 指标 canonical 命名已统一到大写缩写风格（如 `MVRV`、`SMA200W`）。
4. 已具备 MVRV 与 SMA200W 的 cache-first 与缓存回退机制。
5. 已补充 SMA200W 现实可用链路：CoinGecko 历史窗口受限时自动回退 Binance 历史 K 线计算。
6. 已完成 core/cli 测试基线，支持 `metric` 别名兼容输入。

## 当前已知限制

1. 免费版 BGeometrics 配额严格，`MVRV` 仍可能出现 429。
2. 第三核心指标（Supply in Profit / Supply in Loss）尚未进入运行链路。
3. 当前仅支持 BTC 资产。

## v0.3 目标（建议）

1. 接入第三核心指标：Supply in Profit / Supply in Loss。
2. 完成三核心决策规则：`MVRV + SMA200W + Supply in Profit-Loss`。
3. 推进阈值回测与校准，确保结论强度与证据层级匹配。
4. 保持 `Puell Multiple` 在辅助指标层，用于置信度增强而非核心判断。

## 执行顺序（建议）

1. 先定义 Supply in Profit/Loss 的口径与 provider 映射测试。
2. 再接入三核心决策逻辑与边界测试。
3. 最后补齐文档示例与 API 壳层复用验证。
