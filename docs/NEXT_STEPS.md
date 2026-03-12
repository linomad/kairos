# 下一步建议（更新于 2026-03-13，v0.4 落地后）

## 当前进度

1. 已完成 `MVP0.1` monorepo 落地（`apps/cli + packages/core`）。
2. 已完成 v0.2 双核心升级：`MVRV + SMA200W`。
3. 已完成 v0.3 三核心升级：`MVRV + SMA200W + Supply in Profit/Loss`。
4. 已完成 v0.4 回测闭环：`core.runBacktest` + `cli backtest`。
5. 指标 canonical 命名已统一到大写缩写风格（如 `MVRV`、`SMA200W`、`SUPPLYPROFIT`、`SUPPLYLOSS`）。
6. 已接入第三核心特征：`lossShare` 与 `delta30d`（30 天窗口）。
7. 已完成三核心决策语义升级：严格三核心共振触发更强表达。
8. 已完成第三核心稳定性机制：cache-first + fallback + 429 cooldown + 无效尾点过滤。
9. 已完成 core/cli 测试基线扩展，覆盖 provider 映射、决策规则、CLI 别名兼容。
10. 已具备 MVRV 与 SMA200W 的 cache-first 与缓存回退机制。
11. 已补充 SMA200W 现实可用链路：CoinGecko 历史窗口受限时自动回退 Binance 历史 K 线计算。
12. 已完成阈值版本化（`v0.3` profile）与 schema 校验，决策支持 profile 注入。
13. 已生成首版回测基线报告（`2018-01-01` 至 `2026-03-12`）。

## 当前已知限制

1. 免费版 BGeometrics 配额严格，`MVRV` 与 `SUPPLY` 端点均可能出现 429。
2. 回测场景下历史端点 429 仍较常见，可能导致三核心覆盖率不足（基线报告中 full-core=0）。
3. 当前仅支持 BTC 资产。
4. SMA200W 回测需要 1400 日暖启动窗口，早期样本天然存在缺口。

## MVP 目标（建议）

1. 优先提升回测数据覆盖率（离线快照或更稳定历史数据源）。
2. 在覆盖率达标后推进三核心阈值回测与校准，确保结论强度与证据层级匹配。
3. 形成“核心+辅助”的完整置信度框架，保持分层纪律不越权。
4. 规划 `apps/api` 壳层复用验证。

## 执行顺序（建议）

1. 先解决回测历史数据覆盖率问题（特别是 BGeometrics 历史端点配额）。
2. 再推进阈值校准与 profile 对比（`v0.3` vs 候选 profile）。
3. 再接入首批辅助指标并补齐边界测试。
4. 最后推进 API 壳层复用验证与文档示例完善。

## 相关技术文档

- `docs/plans/2026-03-12-mvp0.3-third-core-implementation.md`
- `docs/plans/2026-03-13-mvp0.4-backtest-core-cli-closure.md`
- `docs/reviews/2026-03-13-backtest-calibration-baseline.md`
- `specs/thresholds/v0.3.json`
