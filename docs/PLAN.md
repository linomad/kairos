# crypto-cli 规划分析（更新版）

## 1. 项目定位

`crypto-cli` 是面向加密市场研究与决策辅助的 CLI 工具，不是单一“抄底脚本”。

核心目标：
1. 拉取关键市场/链上指标
2. 输出结构化解释
3. 生成克制、可追溯的结论

---

## 2. 指标分层（当前口径）

### 核心三指标
1. MVRV（估值锚）
2. SMA200W（长期价格结构锚）
3. Supply in Profit / Supply in Loss（盈亏结构锚，v0.3）

### 背景指标
- Price
- ATH
- Drawdown from ATH

### 辅助指标
- Puell Multiple（已降级为辅助）
- Fear & Greed
- Funding Rate
- SOPR
- Exchange Netflow
- ETF Flow
- Options Skew / IV Percentile

---

## 3. 分层架构

### Layer 1: 数据采集层
- 多 provider 接入
- 缓存与降级
- 数据新鲜度校验

### Layer 2: 指标层
- 统一 `MetricSnapshot`
- 指标 canonical 命名统一

### Layer 3: 解释层
- 指标含义标准化描述

### Layer 4: 决策层
- 市场位置
- 买入倾向
- 持仓倾向
- supporting/contradicting signals

### Layer 5: 输出层
- text
- json

### Layer 6: 回测与校准层（v0.4）
- 历史序列对齐
- 日级决策复用
- 分布与前瞻收益统计
- 阈值 profile 驱动

---

## 4. 版本路线

### v0.1（已完成）
- MVRV + Price/ATH/Drawdown
- 保守结论模型

### v0.2（已完成）
- 引入 SMA200W
- 双核心决策：`MVRV + SMA200W`
- 严格核心缺失降级（缺 1 核心最多 medium，缺 2 核心 low）

### v0.3（已完成）
- 第三核心正式进入运行链路（`SUPPLYPROFIT`、`SUPPLYLOSS`）
- 采用 30 天趋势窗口构建第三核心证据（`lossShare`、`delta30d`）
- 完成三核心决策升级与语义扩展（严格三核心共振）
- 完成第三核心 cache-first + fallback + 429 cooldown

### v0.4（已完成）
- 新增 `core.runBacktest` 能力并复用决策模型
- 新增 `cli backtest` 命令壳（text/json 输出）
- 阈值版本化到 profile（`v0.3`），并支持 schema 校验与注入
- 新增回测基线报告，沉淀覆盖率与风险统计口径

### MVP
- 在回测覆盖率达标前提下推进阈值校准
- 加入辅助指标增强置信度

---

## 5. 规则纪律

1. 核心证据决定结论强度。
2. 背景指标只做上下文，不越权。
3. 辅助指标只做增强，不替代核心。
4. 缺失核心指标时严格降级结论。
5. 不输出“确定性见底”表述。

---

## 6. 命名规范

- 指标 canonical 命名统一使用大写缩写风格：`MVRV`、`SMA200W`、`SUPPLYPROFIT`、`SUPPLYLOSS`。
- CLI 对旧命名保留输入兼容（别名映射）。
- 输出字段统一 canonical，避免多口径。
