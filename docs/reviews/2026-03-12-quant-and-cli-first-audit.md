# 交易量化视角与 CLI-First 审阅记录（2026-03-12）

## 审阅范围与约束

- 本次以“交易量化视角”为主，不以实时远端可用性作为结论依据。
- 重点审阅代码逻辑是否自洽、分层是否清晰、规则表达是否与文档一致。
- backend/api/dashboard 暂不纳入本轮决策。

---

## 一、交易量化视角重点结论

### 1) 核心三指标设计评价

当前三核心（`MVRV`、`SMA200W`、`SUPPLYPROFIT/SUPPLYLOSS`）覆盖了三类关键维度：

- 估值锚（MVRV）
- 周期结构锚（Price/SMA200W）
- 全市场盈亏结构锚（Supply in Profit/Loss）

该骨架适合“周期位置判断”，方向正确且具备可解释性。

### 2) 是否最优解

不是全局最优解，但在 MVP 阶段是合理最优折中：

- 优势：结构简洁、解释性强、分层清晰，便于演进和回测。
- 不足：对“交易时机胜率提升”仍缺少衍生品拥挤度与风险偏好/流动性维度。

### 3) 辅助指标优先级（以增量信息为准）

建议先后顺序：

1. Funding Rate（短周期拥挤度）
2. SOPR（链上实现盈亏行为）
3. Fear & Greed（情绪温度）
4. Puell Multiple（矿工周期补充）

原则：每新增指标必须通过“增量信息验证”，不能与现有指标高重复。

### 4) 置信度结论（策略层面）

当前 `high/medium/low` 更偏规则置信度，不是统计学胜率置信度。  
在未完成系统性回测与校准前，不应将其解释为可直接放大的交易概率。

---

## 二、文档-代码一致性审阅与修复结果

### 已修复问题

1. 第三核心中性态误计入 supporting signals（会误导解释层）
   - 修复：中性态不再写入 supportingSignals
   - 代码：`packages/core/src/domain/decision.ts`
   - 测试：`packages/core/tests/decision.test.ts`

2. `providers check` 与 `analyze` cooldown 状态语义不一致
   - 修复：`providersCheck()` 合并缓存中的 cooldown 状态，未来重试窗口内标记为 `degraded`
   - 代码：`packages/core/src/application/service.ts`
   - 测试：`packages/core/tests/service.test.ts`

3. CLI 规格文档与实际实现漂移
   - 修复：`specs/CLI_SPEC.md` 明确区分“当前实现范围”与“规划中命令”
   - 结果：移除当前能力段中未实现示例，避免误导

4. 低优先级命名债（`evaluateV02Decision`）
   - 修复：重命名为版本中性 `evaluateDecision`
   - 代码：`packages/core/src/domain/decision.ts`、`packages/core/src/application/service.ts`
   - 测试：`packages/core/tests/decision.test.ts`

---

## 三、CLI-First 结论记录

在“先不做 backend/api/dashboard”的前提下，下一阶段优先级如下：

1. 先做回测与阈值校准（提高结论可靠性）
2. 再引入首批辅助指标，并做消融测试验证增量价值
3. 持续增强 CLI 可解释输出（核心完备度、置信度理由、降级原因）

目标不是更快扩壳，而是先把 CLI 分析质量做深做稳。
