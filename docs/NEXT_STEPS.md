# 下一步建议

## 当前已确认

1. 项目定位是 **Crypto 分析 CLI**，不是单一 BTC 底部工具
2. 第一阶段聚焦 BTC，但架构要支持未来扩展
3. 核心三指标正式确定为：
   - MVRV
   - Puell Multiple
   - NUPL
4. Price / ATH / Drawdown 属于背景指标
5. Fear & Greed 等属于辅助指标
6. 版本路线采用渐进式落地：v0.1 / v0.2 / v0.3

## 各版本重点

### v0.1
- MVRV
- Price / ATH / Drawdown

### v0.2
- Puell Multiple

### v0.3
- NUPL

## 紧接着要做的事

### Step 1: 工程初始化
- 初始化 TypeScript CLI 工程
- 建立目录结构
- 建立 config / cache / types / providers / metrics / reporting

### Step 2: 先跑通 v0.1
- 接入 Price / ATH / Drawdown
- 接入 MVRV
- 实现 analyze / metrics / metric

### Step 3: 保守版规则落地
- 实现 v0.1 的 marketPosition / buyBias / holdBias
- 严格限制结论强度

### Step 4: 为 v0.2 / v0.3 预留扩展位
- 预留 Puell / NUPL provider 接口
- 预留阈值与评分模块接口

## 我建议下一轮直接进入

1. 初始化工程脚手架
2. 落基础命令
3. 用 mock + 接口骨架先把程序跑起来
4. 再逐步接真实 provider
