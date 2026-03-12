# CLI 规格草案

## 当前实现范围（MVP0.4）

已实现命令：
- `analyze`
- `metrics`
- `metric <name>`
- `providers check`
- `backtest`

未实现命令不会在本节作为“当前能力”展示。

---

## 建议命令名

优先候选：`crypto-cli`

开发阶段可先内部使用更短别名：`crypto`

---

## 1. analyze

综合分析当前指定资产的市场状态，并输出底部/买入/持仓相关判断。

### 示例

```bash
crypto analyze --asset BTC
crypto analyze --json
```

### 输出字段（建议）

- asset
- price
- timestamp
- marketPosition
- buyBias
- holdBias
- confidence
- summary
- supportingSignals[]
- contradictingSignals[]
- staleDataWarnings[]
- metrics[]

---

## 2. metrics

列出当前全部指标快照。

### 示例

```bash
crypto metrics --asset BTC
crypto metrics --json
```

---

## 3. metric <name>

查看单个指标定义、当前值、解释和数据源。

### 示例

```bash
crypto metric MVRV --asset BTC
crypto metric SMA200W --asset BTC
crypto metric ma200w --asset BTC
crypto metric drawdown --asset BTC
```

---

## 4. providers

查看 provider 列表和状态。

### 示例

```bash
crypto providers check
```

---

## 5. backtest

对历史区间执行日级回测，输出结论分布、覆盖率、前瞻收益统计和风险统计。

### 示例

```bash
crypto backtest --asset BTC --from 2018-01-01 --to 2026-03-12
crypto backtest --asset BTC --from 2020-01-01 --to 2020-12-31 --profile v0.3 --json
```

---

## 规划中命令（未实现）

- `report`
- `providers list`
- `config`

以下示例仅用于未来规划，不代表当前可执行：

```bash
crypto report --asset BTC --format markdown
crypto providers list
crypto config show
```

---

## 输出设计原则

1. 人类可读
2. 机器可读
3. 默认简洁，`--verbose` 展开细节
4. 所有结论必须可解释
5. 所有数据应尽量带时间戳与来源
