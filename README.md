# crypto-cli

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

当前已完成 **MVP0.1 第一版实现**（monorepo workspace）：

- `apps/cli`：CLI shell
- `packages/core`：领域模型、provider、规则引擎
- 已支持命令：`analyze`、`metrics`、`metric`、`providers check`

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
pnpm --filter @crypto/cli dev analyze --asset BTC --json
pnpm --filter @crypto/cli dev providers check --json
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
2. **Puell Multiple**
3. **NUPL**（或同类盈亏结构指标）

它们构成项目的判断骨架：
- MVRV：估值锚
- Puell：矿工压力/供给周期锚
- NUPL：全市场盈亏结构锚

## 版本路线

为了做正确的事情，而不是做最快的事情，核心三指标允许分阶段落地：

- **v0.1**：先实现 1 个核心指标（建议 MVRV）+ 必要背景指标
- **v0.2**：接入第 2 个核心指标（Puell Multiple）
- **v0.3**：接入第 3 个核心指标（NUPL）
- **MVP**：核心三指标齐备，并补充背景/辅助指标

## 背景与辅助指标

以下指标仍然重要，但不属于“核心三角”：

### 背景指标
- Price
- ATH
- Drawdown from ATH

### 辅助指标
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

1. 推进 **v0.2**：接入 Puell Multiple，形成“估值 + 矿工周期”双核心证据
2. 增强 provider 策略：引入 MVRV/Puell 多源链路（主源 + 备源）与更细粒度健康状态
3. 补齐 `providers check --probe` 主动探测模式，默认保持低请求频率
4. 新增阈值回测与校准流程，为 v0.3 的 NUPL 接入做准备
5. 规划 `apps/api` 壳层，验证 core 在 HTTP 场景的复用
