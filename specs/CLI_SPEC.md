# CLI 规格草案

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
crypto analyze --format markdown
crypto analyze --with DRAWDOWN,MVRV,SMA200W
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
crypto metrics --verbose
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
crypto metric fear-greed --asset BTC
```

---

## 4. report

生成适合外部推送的格式化报告。

### 示例

```bash
crypto report --asset BTC --format markdown
crypto report --asset BTC --format text
crypto report --asset BTC --format json
```

---

## 5. providers

查看 provider 列表和状态。

### 示例

```bash
crypto providers list
crypto providers check
```

---

## 6. config

管理配置。

### 示例

```bash
crypto config init
crypto config show
crypto config validate
```

---

## 7. backtest（未来）

对结论模型做历史回测。

### 示例

```bash
crypto backtest --asset BTC --from 2020-01-01 --to 2026-01-01
```

---

## 输出设计原则

1. 人类可读
2. 机器可读
3. 默认简洁，`--verbose` 展开细节
4. 所有结论必须可解释
5. 所有数据应尽量带时间戳与来源
