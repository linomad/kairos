# Kairos

> Find the moment that matters.

Signal-driven crypto timing engine for identifying market kairos.

## 命名与寓意

- `Kairos`：源自古希腊语，指“决定性的关键时刻”
- 含义：交易关键不在于时间流逝，而在于识别并把握市场发出的关键节点

一个面向加密货币研究与决策辅助场景的 CLI 工具。

目标不是“预测未来”或“喊单”，而是：

- 拉取 BTC 及未来更多加密资产的关键市场/链上/情绪/衍生品指标
- 对指标进行标准化解释
- 输出当前市场状态判断
- 辅助回答几个关键问题：
  - 现在是否接近底部区域？
  - 当前是否具备买入价值？
  - 对于已持仓者，是否应继续持有、减仓或观察？
- 为未来扩展到更多币种、更多指标、更多分析策略预留接口

## 当前阶段

当前已完成 **v0.4 回测闭环（Core + CLI）**（monorepo workspace）：

- `apps/cli`：CLI shell
- `packages/core`：领域模型、provider、规则引擎
- 已支持命令：`analyze`、`metrics`、`metric`、`providers check`、`backtest`
- 已完成核心升级：`MVRV + SMA200W + Supply in Profit/Loss` 三核心判断
- 已完成回测闭环：`core.runBacktest` + `cli backtest`
- 已完成阈值版本化：`v0.3` profile（支持 schema 校验与注入）
- 已完成命名统一：指标 canonical 采用大写缩写风格（如 `MVRV`、`SMA200W`、`SUPPLYPROFIT`、`SUPPLYLOSS`）
- 已支持第三核心 CLI 别名：
  - `supplyprofit` / `supply-profit` / `supply-in-profit` / `sip`
  - `supplyloss` / `supply-loss` / `supply-in-loss` / `sil`

## 目录结构

- `apps/cli/`：命令行入口与输出渲染
- `packages/core/`：核心领域逻辑、provider、缓存、用例编排
- `apps/api/`：未来 API 壳预留
- `apps/web/`：未来 Web 壳预留
- `research/py/`：未来 Python 研究副栈预留
- `docs/`：规划、架构、路线图
- `specs/`：指标定义、评分规则、CLI 规格

## 本地运行

```bash
pnpm install
pnpm -r test
pnpm --filter @kairos/cli dev analyze --asset BTC --json
pnpm --filter @kairos/cli dev providers check --json
pnpm --filter @kairos/cli dev backtest --asset BTC --from 2018-01-01 --to 2026-03-12 --json
```

## 项目定位

这不是一个“BTC 底部分析器”，而是一个更上层的：

> **Crypto 市场分析 CLI / 指标引擎 / 研究辅助工具**

第一阶段聚焦 BTC，因为 BTC 是整个加密市场的锚。
但从架构上，这个项目应该能够逐步支持：

- 更多资产（ETH / SOL / 宏观代理指标）
- 更多策略（底部识别 / 过热识别 / 持仓风险判断）
- 更多输出形式（terminal / markdown / json / 自动推送）

## 核心三指标（不轻易改变）

这个项目当前确定的底部/低估判断核心三指标是：

1. **MVRV**
2. **SMA200W**
3. **Supply in Profit / Supply in Loss**

它们构成项目的判断骨架：
- MVRV：估值锚
- SMA200W：长期成本/周期价格锚
- Supply in Profit / Supply in Loss：全市场盈亏结构锚

## 版本路线

为了做正确的事情，而不是做最快的事情，核心三指标允许分阶段落地：

- **v0.1**：先实现 1 个核心指标（建议 MVRV）+ 必要背景指标
- **v0.2**：接入第 2 个核心指标（SMA200W）
- **v0.3**：接入第 3 个核心指标（Supply in Profit / Supply in Loss）✅
- **v0.4**：回测闭环（Core + CLI + 版本化阈值）✅
- **MVP**：核心三指标齐备，并补充背景/辅助指标

## v0.3 技术落地（已完成）

v0.3 已落地第三核心的完整运行链路：

1. 数据层：
   - 通过 `bitcoin-data.com` 接入 `supply-profit` 与 `supply-loss` 双端点
   - 使用 30 天窗口按日期对齐并计算趋势特征
2. 指标层：
   - 新增 canonical：`SUPPLYPROFIT`、`SUPPLYLOSS`
   - 保留原始双值，并派生 `lossShare` 与 `delta30d`
3. 决策层：
   - 采用固定阈值 + 趋势阈值规则
   - 严格三核心共振才触发更强语义（如“底部构建区”）
4. 稳定性：
   - 实现 cache-first + fallback + 429 cooldown
   - 冷却期内避免重复打满免费配额
   - 增加无效尾点（0/0）过滤，确保使用“最新有效数据点”

详细方案与落地记录见：
- `docs/plans/2026-03-12-mvp0.3-third-core-implementation.md`

## v0.4 技术落地（已完成）

v0.4 已落地回测能力闭环：

1. 能力层：
   - `packages/core` 新增 `runBacktest`，复用 `evaluateDecision`
   - 输出覆盖率、结论分布、30/90/180 天前瞻收益、区间最大回撤
2. 阈值层：
   - 决策阈值从代码常量迁移到版本化 profile（`v0.3`）
   - 增加 schema 校验，支持显式注入 profile
3. Provider 层：
   - 增加历史序列能力（MVRV、日线收盘价）
   - CoinGecko 历史受限时回退 Binance 日线
4. CLI 层：
   - 新增 `backtest` 命令壳（参数校验 + text/json 渲染）
5. 文档与验证：
   - 新增实施文档与回测基线报告
   - 已通过 `typecheck / test / build`

详细方案与基线记录见：
- `docs/plans/2026-03-13-mvp0.4-backtest-core-cli-closure.md`
- `docs/reviews/2026-03-13-backtest-calibration-baseline.md`

## 背景与辅助指标

以下指标仍然重要，但不属于“核心三角”：

### 背景指标
- Price
- ATH
- Drawdown from ATH

### 辅助指标
- Puell Multiple
- Fear & Greed
- Funding Rate
- SOPR
- Exchange Netflow
- ETF Flow
- Options Skew / IV Percentile

## 核心愿景

这个项目真正的价值在于：

1. **先把事实拉出来**：价格、估值、盈亏结构、矿工周期、情绪、衍生品
2. **再把事实组织起来**：标准化展示、分层解释、数据新鲜度校验
3. **最后才给判断**：底部概率、买入价值、持仓风险、结论置信度

## 下一步

1. 优先提升回测数据覆盖率（解决历史端点 429，准备离线快照或更稳定历史数据源）
2. 在覆盖率达标后推进阈值校准（产出 profile 对比与默认阈值升级建议）
3. 推进 **MVP**：引入辅助指标（优先 Funding / SOPR / Fear & Greed / Puell）增强置信度
4. 规划 `apps/api` 壳层，验证 core 在 HTTP 场景的复用
