# v0.1 范围定义

## 版本目标

v0.1 的目标不是做成完整产品，而是验证以下 4 件事：

1. CLI 主流程是否成立
2. 第一个核心指标（MVRV）能否稳定拉取
3. 能否输出可解释但克制的基础结论
4. 架构是否为后续核心指标扩展留出空间

---

## 一、v0.1 必做功能

### 1. 资产范围
- 只支持 `BTC`
- 内部类型允许未来扩展其他资产

### 2. 核心指标范围
- v0.1 只正式实现 **MVRV**

### 3. 背景指标范围
- Price
- ATH
- Drawdown from ATH

### 4. 命令范围
- `crypto analyze --asset BTC`
- `crypto metrics --asset BTC`
- `crypto metric mvrv --asset BTC`

### 5. 输出范围
- 默认终端文本输出
- `--json`

### 6. 结论范围
- marketPosition
- buyBias
- holdBias
- supportingSignals
- contradictingSignals
- staleDataWarnings

### 7. Provider 范围
- Price / ATH / Drawdown provider
- MVRV provider

### 8. 缓存范围
- 基础本地缓存
- provider 失败时可兜底

---

## 二、v0.1 明确不做功能

- SMA200W 正式实现（v0.2）
- Supply in Profit / Supply in Loss 正式实现（v0.3）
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

1. `crypto analyze --asset BTC` 能稳定输出结果
2. MVRV 与背景指标具备数据来源、时间戳、解释信息
3. provider 失败时系统能合理降级
4. 结论不是黑盒，支持与反对证据可追溯
5. 项目结构允许 v0.2 / v0.3 持续扩展而不推翻架构

---

## 四、后续版本路线

### v0.2
- 引入 SMA200W
- 升级 analyze 为 `MVRV + SMA200W` 双核心

### v0.3
- 引入 Supply in Profit / Supply in Loss
- 形成核心三角

### MVP
- 引入 Puell / Fear & Greed / Funding / SOPR 等辅助指标
- 构建更完整的 BTC 分析面板

---

## 五、项目纪律

v0.1 的使命是证明骨架正确，而不是证明系统无所不能。
