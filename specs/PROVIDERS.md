# 数据源规划

## 目标

为核心指标、背景指标、辅助指标定义：
- 主数据源
- 备选数据源
- 降级策略
- 数据新鲜度要求

---

## 一、核心指标

### 1. MVRV

#### 主数据源候选
- Option A: BGeometrics / bitcoin-data.com
- Option B: Glassnode

#### 建议
- 主源：BGeometrics
- 长期增强：Glassnode adapter
- 兜底：本地缓存（含 cache-first + 降级）

#### 新鲜度要求
- 建议 < 72h
- > 72h：降低置信度
- > 7d：不用于强结论

### 2. SMA200W

#### 指标定义
- 以日线价格计算最近 1400 日简单移动平均
- 决策入模使用 `Price/SMA200W`

#### 主数据源候选
- Option A: CoinGecko market chart（日线）
- Option B: 交易所历史 K 线（日线/周线）

#### 建议
- 主源：CoinGecko（当前已落地）
- 兜底：本地缓存（24h cache-first，失败回退）

#### 新鲜度要求
- 建议 < 48h
- > 48h：降低置信度

### 3. Supply in Profit / Supply in Loss（v0.3）

#### 主数据源候选
- Option A: Glassnode
- Option B: 其他链上数据供应商（口径一致前提）

#### 建议
- v0.3 前先固定口径和字段定义
- 先完成回测对齐，再进入生产规则

---

## 二、背景指标

### Price / ATH / Drawdown

#### 主数据源候选
- Option A: CoinGecko
- Option B: Binance
- Option C: CoinMarketCap

#### 建议
- 主源：CoinGecko
- 备源：Binance（后续）

#### 新鲜度要求
- Price：< 1h
- ATH：< 7d

---

## 三、辅助指标

### Puell Multiple
- 当前定位：辅助指标（不属于核心）
- 建议数据源：BGeometrics / Glassnode
- 用途：增强置信度，不直接决定核心结论

### 其他辅助指标
- Fear & Greed
- Funding Rate
- SOPR
- Exchange Netflow
- ETF Flow
- Options Skew / IV Percentile

---

## 四、统一数据结构建议

```ts
{
  value: number,
  source: string,
  fetchedAt: string,
  effectiveAt?: string,
  freshnessHours?: number,
  stale: boolean,
  confidence?: 'high' | 'medium' | 'low'
}
```

---

## 五、降级策略原则

1. 核心指标缺失时，严控结论强度。
2. 核心指标过旧时，必须明确降置信。
3. Price / ATH 缺失时，analyze 直接失败。
4. 辅助指标缺失不阻塞核心判断，但影响结论完整度。
5. 缓存是兜底，不是伪装正常数据的手段。
