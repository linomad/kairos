# v0.1 范围定义

## 版本目标

v0.1 的目标不是做成完整产品，而是验证以下 4 件事：

1. CLI 主流程是否成立
2. 第一个核心指标能否稳定拉取
3. 能否输出可解释但克制的基础结论
4. 架构是否为后续接入另外两个核心指标留出了空间

---

## 一、v0.1 必做功能

### 1. 资产范围
- 只支持 `BTC`
- 但内部类型设计要允许未来扩展其他资产

### 2. 核心指标范围
v0.1 只正式实现 **1 个核心指标**：
- MVRV

### 3. 背景指标范围
同时实现以下背景指标：
- Price
- ATH
- Drawdown from ATH

### 4. 命令范围
至少实现：
- `crypto analyze --asset BTC`
- `crypto metrics --asset BTC`
- `crypto metric mvrv --asset BTC`

### 5. 输出范围
至少支持：
- 默认终端文本输出
- `--json`

### 6. 结论范围
`analyze` 至少输出：
- marketPosition
- buyBias
- holdBias
- supportingSignals
- contradictingSignals
- staleDataWarnings

但必须遵守：
- 结论要保守
- 不做强底部宣告
- 不做强买卖建议

### 7. Provider 范围
至少接入：
- Price / ATH / Drawdown provider
- MVRV provider

### 8. 缓存范围
- 支持基础本地缓存
- provider 失败时可兜底

---

## 二、v0.1 明确不做功能

以下内容明确不进入 v0.1：

- Puell Multiple 正式实现
- NUPL 正式实现
- Fear & Greed 正式实现
- ETH / SOL 等多资产正式支持
- 自动下单
- Web UI
- 邮件 / Slack / 飞书推送
- 回测系统
- Funding / SOPR / ETF Flow 等辅助指标实现
- 用户自定义策略编排
- 数据库持久化

---

## 三、v0.1 的完成标准

满足以下条件，可视为 v0.1 完成：

1. 运行 `crypto analyze --asset BTC` 能稳定输出结果
2. MVRV 与背景指标具备数据来源、时间戳、解释信息
3. 当 provider 失败时，系统能合理降级
4. 结论不是黑盒，能看到支持与反对证据
5. 项目结构允许 v0.2 / v0.3 继续接入 Puell 与 NUPL，而不推翻现有架构

---

## 四、后续版本路线

### v0.2
- 引入 Puell Multiple
- 升级 analyze 规则为“估值 + 矿工周期”

### v0.3
- 引入 NUPL
- 形成核心三角
- 才允许更强的底部构建判断

### MVP
- 加入 Fear & Greed / Funding / SOPR 等辅助指标
- 建立更完整的 BTC 分析面板

---

## 五、项目纪律

v0.1 的使命是：

> 证明这个 CLI 的骨架成立，
> 并且证明它的骨架是“对的”。

不是证明它已经无所不能。

如果 v0.1 为了快而偷换核心指标，
后面每一步扩展都会带着方向性债务。
