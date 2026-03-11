# 下一步建议（更新于 2026-03-12）

## 当前进度

1. 已完成 `MVP0.1` monorepo 落地（`apps/cli + packages/core`）
2. 已实现命令：
   - `analyze`
   - `metrics`
   - `metric <name>`
   - `providers check`
3. 已接入真实数据源：
   - CoinGecko（Price / ATH）
   - BGeometrics（MVRV）
4. 已完成测试基线：
   - core 单元 + 集成
   - CLI 冒烟
5. 已完成 MVRV 优化：
   - cache-first（默认 24h）
   - 429 cooldown（默认 2h，避免重复打远端）

## 当前已知限制

1. 免费版 BGeometrics 配额严格，仍可能出现 429
2. 核心三指标当前仅 MVRV 实装，Puell / NUPL 尚未进入运行链路
3. 当前仅支持 BTC 资产

## v0.2 目标（建议）

1. 接入 Puell Multiple（核心第二指标）
2. 完成双核心决策规则（MVRV + Puell）
3. provider 多源能力：
   - 主源失败时切备源
   - `providers check` 输出更细状态（up/degraded/down）
4. 规则验证：
   - 关键阈值回测
   - 决策强度与证据匹配校准

## 执行顺序（建议）

1. 先补 Puell provider 与映射测试
2. 再落双核心决策逻辑与边界测试
3. 最后优化 provider 健康检查与文档/示例输出
