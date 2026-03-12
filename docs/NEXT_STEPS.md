# 下一步建议（更新于 2026-03-12，v0.3 落地后）

## 当前进度

1. 已完成 `MVP0.1` monorepo 落地（`apps/cli + packages/core`）。
2. 已完成 v0.2 双核心升级：`MVRV + SMA200W`。
3. 已完成 v0.3 三核心升级：`MVRV + SMA200W + Supply in Profit/Loss`。
4. 指标 canonical 命名已统一到大写缩写风格（如 `MVRV`、`SMA200W`、`SUPPLYPROFIT`、`SUPPLYLOSS`）。
5. 已接入第三核心特征：`lossShare` 与 `delta30d`（30 天窗口）。
6. 已完成三核心决策语义升级：严格三核心共振触发更强表达。
7. 已完成第三核心稳定性机制：cache-first + fallback + 429 cooldown + 无效尾点过滤。
8. 已完成 core/cli 测试基线扩展，覆盖 provider 映射、决策规则、CLI 别名兼容。
9. 已具备 MVRV 与 SMA200W 的 cache-first 与缓存回退机制。
10. 已补充 SMA200W 现实可用链路：CoinGecko 历史窗口受限时自动回退 Binance 历史 K 线计算。

## 当前已知限制

1. 免费版 BGeometrics 配额严格，`MVRV` 与 `SUPPLY` 端点均可能出现 429。
2. 第三核心在“冷启动且无缓存”时，若命中 429 + cooldown，将暂时缺失并触发保守降级。
3. 当前仅支持 BTC 资产。

## MVP 目标（建议）

1. 引入辅助指标（优先 Puell / Fear & Greed / Funding / SOPR）增强置信度。
2. 推进三核心阈值回测与校准，确保结论强度与证据层级匹配。
3. 形成“核心+辅助”的完整置信度框架，保持分层纪律不越权。
4. 规划 `apps/api` 壳层复用验证。

## 执行顺序（建议）

1. 先完成 v0.3 回测与阈值校准（避免仅凭静态阈值长期运行）。
2. 再接入首批辅助指标并补齐边界测试。
3. 最后推进 API 壳层复用验证与文档示例完善。

## 相关技术文档

- `docs/plans/2026-03-12-mvp0.3-third-core-implementation.md`
