# 数据源规划

## 目标

为核心三指标、背景指标、辅助指标分别定义：
- 主数据源
- 备选数据源
- 降级策略
- 数据新鲜度要求

项目的原则是：

> 先把“正确的核心指标”定准，再接受它们可能需要分阶段接入。

而不是反过来，因为实现容易，就把辅助指标抬成核心。

---

## 一、核心三指标

### 1. MVRV

#### 指标用途
- 判断 BTC 是否处于历史低估区 / 高估区
- 作为核心估值锚

#### 主数据源候选
##### Option A: BGeometrics / bitcoin-data.com
- 优点：
  - 免费链上周期指标来源
  - 与参考文章路线一致
- 风险：
  - 免费服务稳定性与字段口径需要持续验证

##### Option B: Glassnode
- 优点：
  - 专业度高
  - 口径成熟
- 风险：
  - 成本高

#### 建议
- **v0.1 主源：BGeometrics / bitcoin-data.com**
- **未来增强：Glassnode adapter**
- **兜底：本地缓存**

#### 新鲜度要求
- 建议 < 72h
- > 72h：降低置信度
- > 7d：不用于强结论

---

### 2. Puell Multiple

#### 指标用途
- 判断矿工收入相对历史水平的位置
- 作为核心供给周期锚

#### 主数据源候选
##### Option A: BGeometrics / bitcoin-data.com
- 优点：
  - 免费可得
  - 与 MVRV 同源实现更方便
- 风险：
  - 需核验定义与更新时间

##### Option B: Glassnode
- 优点：
  - 专业链上平台
- 风险：
  - 成本高

#### 建议
- **v0.2 主源：BGeometrics / bitcoin-data.com**
- **未来增强：Glassnode adapter**
- **兜底：本地缓存**

#### 新鲜度要求
- 建议 < 72h
- > 72h：降低置信度
- > 7d：不用于强结论

---

### 3. NUPL

#### 指标用途
- 判断全市场未实现盈亏结构
- 作为核心盈亏结构锚

#### 主数据源候选
##### Option A: BGeometrics / bitcoin-data.com
- 优点：
  - 若可提供，将大幅降低实现复杂度
- 风险：
  - 需确认是否直接提供 NUPL 或近似等价指标

##### Option B: Glassnode
- 优点：
  - 专业口径更成熟
- 风险：
  - 成本高

##### Option C: 同类盈亏结构指标替代
- 优点：
  - 如果 NUPL 数据源受限，可先用等价或近似结构指标替代
- 风险：
  - 必须明确说明“替代口径”，不能混称

#### 建议
- **v0.3 优先尝试 BGeometrics / bitcoin-data.com**
- **若不可得，则采用口径清晰的同类盈亏结构指标替代，并在文档中显式标注**
- **长期目标：支持专业源 adapter**

#### 新鲜度要求
- 建议 < 72h
- > 72h：降低置信度
- > 7d：不用于强结论

---

## 二、背景指标

### 1. Price / ATH / Drawdown

#### 指标用途
- 提供价格背景
- 计算距离 ATH 的回撤位置
- 作为市场位置上下文，不作为核心铁证

#### 主数据源候选
##### Option A: CoinGecko
- 优点：免费、易接入、覆盖广

##### Option B: Binance
- 优点：价格实时性高

##### Option C: CoinMarketCap
- 优点：市场数据覆盖度高
- 风险：很多能力依赖 key

#### 建议
- **主源：CoinGecko**
- **备源：Binance**
- **扩展：CoinMarketCap**

#### 新鲜度要求
- 价格：< 1h
- ATH：< 7d

---

## 三、辅助指标

### 1. Fear & Greed
- 主源建议：Alternative.me
- 兜底：缓存
- 角色：辅助确认，不参与核心层定义

### 2. Funding Rate
- 候选：CoinGlass / 交易所接口

### 3. 其他辅助指标
- SOPR / Reserve Risk / Exchange Netflow / ETF Flow / Options 数据源后续单独评估

---

## 四、统一数据结构建议

每条指标数据都建议带上：

```ts
{
  value: number | string,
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

1. 核心指标缺失时，不能硬给强结论
2. 核心指标过旧时，必须明确降置信
3. 背景指标缺失时，analyze 应直接失败或严重降级
4. 辅助指标缺失时，不影响核心判断骨架，但影响结论完整度
5. 缓存是兜底，不是伪装正常数据的遮羞布
