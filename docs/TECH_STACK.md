# 技术栈选型评估

## 结论

对于 `crypto-cli` 这个项目，当前最推荐的主技术栈是：

- **TypeScript**
- **Node.js**

这是一个基于项目未来演化方向做出的选择，而不是出于语言偏好。

项目当前明确的演化路径是：

1. 先实现 **CLI**
2. 再沉淀为 **core package**
3. 后续提供 **backend API**
4. 再新增 **frontend 页面**
5. 最终形成一个可复用的 crypto 分析能力内核

在这条路径下，TypeScript 是当前整体最平衡、最不容易后悔的选择。

---

## 一、为什么 TypeScript 是主推荐

### 1. 最契合未来的产品演化路线

这个项目从一开始就不应被当作“本地脚本”来看待。

它更像一个逐步成长的产品内核：
- CLI 只是第一层壳
- backend 是第二层壳
- frontend 是第三层壳
- 真正长期存在的，是中间那层分析引擎与领域模型

TypeScript 非常适合这种结构，因为它天然支持：
- 核心逻辑复用
- 类型定义复用
- schema 复用
- 前后端共用领域模型

也就是说，未来你可以自然演化成：
- `packages/core`
- `apps/cli`
- `apps/api`
- `apps/web`

而 CLI / API / Web 三者都调用同一个 core。

---

### 2. 前后端同语言，长期维护成本低

如果未来前端使用 React / Next.js，那么前端天然就是 TypeScript 生态。

此时如果后端和核心层也使用 TypeScript，会获得几个非常现实的好处：

- API 类型可复用
- DTO / schema 一致
- 前后端数据模型不易漂移
- 调试、重构、联调成本更低
- 团队认知负担更小

对于一个会逐步长成“产品”的项目来说，这个优势非常大。

---

### 3. 适合这个项目的结构：adapter + rules + reporting

`crypto-cli` 本质上不是一个高性能计算程序，而是一个：
- 数据采集系统
- 指标计算系统
- 规则判断系统
- 报告输出系统

它会天然包含大量这样的抽象：
- Provider
- MetricDefinition
- MetricResult
- AnalysisContext
- DecisionRule
- AnalyzeResult
- ReportRenderer

TypeScript 对这类“模块化业务逻辑 + 明确数据结构”的项目非常合适。

---

### 4. CLI 能力已经足够成熟

Node/TypeScript 早就不是“只能做网页”的东西。

用于 CLI 的成熟工具很多，例如：
- `commander`
- `cac`
- `chalk`
- `ora`
- `zod`
- `undici`
- `vitest`

而这个项目的 CLI 主要工作是：
- 拉取 API 数据
- 清洗和组装数据
- 跑规则
- 输出 text / json / markdown

这不是 Node 的弱项。

---

### 5. 从 CLI 到 backend 的迁移成本低

如果现在就用 TypeScript，未来从 CLI 走到 backend API 并不是“推翻重写”，而只是：

- 把已有核心逻辑抽到 `core`
- CLI 继续做一个 shell
- backend 再增加一个 HTTP shell

这是非常自然的演化方式。

---

## 二、为什么不是 Python 作为主栈

Python 不是不强，相反，它在某些维度非常强。

### Python 的主要优势
- 数据分析生态强（pandas / numpy）
- 回测、实验、notebook 非常方便
- 做指标研究与原型验证效率高

如果这个项目的主要目标是：
- 历史回测
- 因子研究
- 统计实验
- notebook 驱动的研究流程

那么 Python 甚至会比 TypeScript 更合适。

### 但 Python 不适合作为当前主栈的原因

#### 1. 产品一体化不如 TypeScript 顺
你未来已经明确要：
- CLI
- backend
- frontend

而前端几乎一定是 TypeScript 生态。

如果主栈选 Python，未来往往会变成：
- Python 负责分析
- Node/TS 负责前端
- backend 在两边摇摆

最后容易出现：
- 类型定义重复
- API schema 重复
- 领域模型分裂
- 维护成本上升

#### 2. 核心逻辑跨端复用较弱
Python 适合做“研究中心”，但不太适合做“跨 CLI / API / 前端协同的产品核心层”。

所以它更适合成为未来的**研究副栈**，而不是当前的**产品主栈**。

---

## 三、为什么不是 Go / Rust 作为主栈

### Go
Go 的优势：
- 工程简洁
- 部署方便
- 并发服务强
- 二进制交付好

但对这个项目来说，它的问题在于：
- 前端无法共享类型与 schema
- 领域逻辑迭代没有 TypeScript 灵活
- 对产品型项目的一体化演化不如 TypeScript 顺滑

### Rust
Rust 的优势：
- 极致性能
- 极致安全
- 系统级控制力

但当前阶段使用 Rust，大概率属于过度设计。

这个项目当前真正缺的不是性能，而是：
- 清晰的领域模型
- 快速迭代能力
- 良好的跨层复用能力

Rust 不仅不能优先解决这些问题，反而可能放大早期开发成本。

---

## 四、推荐的技术策略

最合理的方式不是“TypeScript vs Python 二选一”，而是：

### 产品主栈：TypeScript
用于：
- CLI
- core package
- backend API
- future frontend integration

### 研究副栈：Python（未来可选）
用于：
- 历史回测
- notebook 实验
- 阈值验证
- 数据探索

也就是说：

> **产品骨架用 TypeScript，研究工具允许未来补 Python。**

这样既不会牺牲产品演化的整体性，
也不会在未来做回测时把自己锁死。

---

## 五、推荐的项目结构演化

### 当前阶段（单仓库起步）

```text
crypto-cli/
  docs/
  specs/
  src/
  data/
```

### 后续建议演化为

```text
crypto-cli/
  apps/
    cli/
    api/
    web/
  packages/
    core/
  research/
    py/
  docs/
  specs/
```

### 各部分职责

#### `packages/core`
负责：
- asset types
- metric types
- provider interfaces
- analysis engine
- decision rules
- report models
- schema validation

#### `apps/cli`
负责：
- 命令行入口
- 参数解析
- 调用 core
- 输出 text/json/markdown

#### `apps/api`
负责：
- HTTP API
- caching
- provider orchestration
- 供 web/frontend 使用

#### `apps/web`
负责：
- dashboard
- 指标展示
- 历史分析页面
- 交互查询

#### `research/py`
负责：
- notebook
- 回测脚本
- 历史阈值校验
- 数据研究实验

---

## 六、当前阶段建议依赖

### 基础
- `typescript`
- `tsx`
- `pnpm`

### CLI
- `commander` 或 `cac`

### 类型与配置
- `zod`
- `dotenv`

### 网络请求
- `undici`

### 输出
- `chalk`
- `ora`

### 测试
- `vitest`

### 构建（后续可选）
- `tsup`

---

## 七、当前不建议过早引入的复杂度

为了避免 TypeScript 项目一开始就膨胀，当前阶段不建议过早引入：

- 复杂 monorepo 工具链
- 过多 lint / format / hook 工具
- 重型框架（如 Nest）
- 复杂 ORM / 数据库
- 过度抽象的泛型系统

当前最重要的不是“工程看起来很先进”，而是：
- 核心领域模型清晰
- provider 抽象清晰
- CLI 先跑通
- v0.1 规则先落地

---

## 八、正式建议

### 主技术栈
- **TypeScript + Node.js**

### 原因归纳
1. 最适合从 CLI 演化到 core + backend + frontend
2. 前后端类型复用能力最强
3. 适合当前项目的 adapter/rule-engine 结构
4. 不会因为研究性需求而牺牲产品整体性
5. 长期总成本最低

### 保留策略
- 未来如需更强回测与研究能力，再引入 Python 作为副栈
- 不在当前阶段让 Python 反客为主

---

## 九、最终结论

对于 `crypto-cli` 这个项目：

> **TypeScript 不是因为“最酷”才被选中，**
> **而是因为它最符合这个项目从 CLI 走向核心包、backend 和 frontend 的长期演化路径。**

如果只看今天，Python 很诱人。
如果看未来三步，TypeScript 更稳。

而这个项目现在最需要的，不是局部最优，
而是**全局演化上的稳定性**。
