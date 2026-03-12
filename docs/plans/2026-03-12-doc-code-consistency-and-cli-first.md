# Doc-Code Consistency and CLI-First Improvements Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Align implementation with documented behavior, remove misleading decision signals, and capture quant + CLI-first review outcomes in project docs.

**Architecture:** Keep the existing layered architecture (`infrastructure -> application -> domain -> cli`) unchanged. Fix inconsistencies at source of truth (domain rules and service health reporting), then synchronize docs to actual product scope.

**Tech Stack:** TypeScript, Vitest, Commander CLI, markdown specs/docs.

---

### Task 1: Fix neutral third-core signal classification (domain correctness)

**Files:**
- Modify: `packages/core/src/domain/decision.ts`
- Test: `packages/core/tests/decision.test.ts`

1. Add failing test asserting neutral `SUPPLYLOSS` state does not become `supportingSignals`.
2. Run targeted test to confirm RED.
3. Implement minimal decision logic change for neutral branch.
4. Re-run targeted test to confirm GREEN.

### Task 2: Fix providers-check vs analyze cooldown consistency (application correctness)

**Files:**
- Modify: `packages/core/src/application/service.ts`
- Test: `packages/core/tests/service.test.ts`

1. Add failing test asserting `providersCheck()` reflects cooldown state as degraded.
2. Run targeted test to confirm RED.
3. Implement minimal service logic to merge cooldown state into provider health output.
4. Re-run targeted test to confirm GREEN.

### Task 3: Clean low-priority naming debt (maintainability)

**Files:**
- Modify: `packages/core/src/domain/decision.ts`
- Modify: `packages/core/src/application/service.ts`
- Modify: `packages/core/tests/decision.test.ts`

1. Rename `evaluateV02Decision` to version-neutral `evaluateDecision`.
2. Update all internal references and tests.
3. Run targeted tests.

### Task 4: Sync docs with actual scope and record this review

**Files:**
- Modify: `specs/CLI_SPEC.md`
- Add: `docs/reviews/2026-03-12-quant-and-cli-first-audit.md`

1. Update CLI spec to clearly separate implemented commands vs future commands.
2. Remove unsupported examples from current command sections.
3. Add review document with:
   - quant-focused analysis summary (runtime-independent)
   - doc-code consistency findings and fixes
   - CLI-first recommendations

### Task 5: Full verification

1. Run `pnpm -r test`.
2. Confirm all tests pass and output is clean.
3. Summarize changes with file-level references.
