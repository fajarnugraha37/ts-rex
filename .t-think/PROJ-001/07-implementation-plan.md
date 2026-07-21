# Implementation Plan — PROJ-001: Closing the Type-Runtime Gap for `.raw<T>()`

**Status:** DRAFT  
**Phase:** IMPLEMENTATION_PLAN  
**Date:** 2026-07-21  
**Planner:** t-planner  
**Approved Solution:** Option B + M5 (Copy native match.groups + parse raw strings)

---

## 1. Executive Summary

This plan implements the approved solution (Option B + M5) to close the type-runtime consistency gap (BG-01) for `RegexBuilder.raw<NewCaptures>()`. The gap is that capture groups declared via `.raw<T>()` generic parameter are present in TypeScript types but absent at runtime.

The solution combines two complementary changes:
1. **M5 (parse raw strings)**: Parse raw AST nodes in `_extractCaptureNames()` to extract named capture groups and include them in `groupNames`, so they flow through the standard MatchResultClass assignment path.
2. **Option B (safety net)**: After assigning from `groupNames`, enumerate all native `match.groups` properties and copy any remaining ones not already mapped.

This produces a defense-in-depth approach: primary extraction path for type-safe usage + safety net for generic mismatches and omitted generics.

**Plan scope:** 7 atomic items (2 MODIFY, 4 CREATE_TEST, 1 VERIFY)  
**Key files affected:** `src/core/builder.ts`  
**Test files created:** `tests/raw-captures/raw-captures.test.ts`  
**Estimated effort:** Small (targeted, focused changes)

---

## 2. Background and Context

### Problem
Evidence F-013 confirmed that `rx().raw<{id:string}>('(?<id>\\d+)').compile().exec('user123')` returns a result with keys `['isMatch', 'match']` only; `result.id` is `undefined`. This contradicts the TypeScript type which declares `id: string`.

### Root Cause Chain (from system model BG-01)
1. `_extractCaptureNames()` skips `type: 'raw'` AST nodes (F-003, F-004)
2. Raw-declared capture names never enter `groupNames` (F-005)
3. `MatchResultClass` assigns only names present in `groupNames` (F-007)
4. Fast path (no captures) returns simple POJO with no capture properties (F-006)

### Approved Solution: Option B + M5
- **Change 1** (`_extractCaptureNames()`): Add `type: 'raw'` branch. Use regex to extract capture names from raw string values. These flow into `groupNames` then `MatchResultClass` assignment.
- **Change 2** (`MatchResultClass`): After the `groupNames` loop, enumerate all native `raw.groups` keys via `Object.keys()` and copy any properties not already mapped. This catch-all ensures safety even when generic parameter is omitted or mismatched.

### Constraints
- C1: Backward compatible — existing behavior for all non-raw captures must be preserved
- C2: Zero runtime dependencies — only built-in regex and Object methods
- C3: No public API signature changes — only private method/constructor changes

---

## 3. Planning Targets

| ID | Target | Source | Verification |
|----|--------|--------|-------------|
| PTGT-001 | Raw capture names extracted from AST `type: 'raw'` nodes | T-01, M5 | Unit test: raw captures appear as own properties |
| PTGT-002 | Runtime assignment of raw-declared captures via `groupNames` path | T-01, T-02 | Unit test: typed raw captures have correct string values |
| PTGT-003 | Safety net for unregistered raw captures via native groups enumeration | T-03, M5 fallback | Unit test: raw() without generic still populates properties |
| PTGT-004 | Failed match returns `undefined` for all raw-declared captures | T-02, acceptance signal | Unit test: on failed match, raw capture properties are undefined |
| PTGT-005 | Backward compatibility preserved | C1 | Full test suite passes; existing test output unchanged |
| PTGT-006 | Multiple raw nodes and raw+capture combination work correctly | T-01, T-03 | Unit test: all captures populated in composite patterns |

---

## 4. Dependency Graph (Topological Order)

```
PLN-001 (MODIFY _extractCaptureNames — raw node parsing)
  |
  +---> PLN-002 (MODIFY MatchResultClass — safety net enumeration)
  |      |
  |      +---> PLN-004 (CREATE_TEST — safety net: no generic / generic mismatch)
  |      |
  |      +---> PLN-003 (CREATE_TEST — primary: typed raw captures work)
  |      |
  |      +---> PLN-006 (CREATE_TEST — multi raw + capture combo)
  |
  +---> PLN-005 (CREATE_TEST — failed match: all raw captures undefined)
  |
  +---> PLN-003 (shared dep)
  +---> PLN-006 (shared dep)

PLN-007 (VERIFY — run full test suite) -> depends on PLN-003..PLN-006
```

**Execution order:** PLN-001 -> PLN-002 -> PLN-005 -> PLN-004 -> PLN-003 -> PLN-006 -> PLN-007

---

## 5. Detailed Plan Items

### PLN-001: MODIFY `_extractCaptureNames()` — Add raw node parsing
- **Target:** `src/core/builder.ts`, lines 132-154
- **Operation:** MODIFY — add else-if branch for `node.type === 'raw'`
- **Precondition:** Existing `_extractCaptureNames()` handles `capture` nodes correctly
- **Change:** Add after `if (node.type === 'capture')` block:
  ```typescript
  else if (node.type === 'raw' && node.value) {
    const rawCaptureRe = /\(\?<([a-zA-Z_][a-zA-Z0-9_]*)>/g;
    let match;
    while ((match = rawCaptureRe.exec(node.value)) !== null) {
      names.push(match[1]);
    }
  }
  ```
- **Verification:** Unit test confirms raw capture names appear in `groupNames` indirectly via `result` properties
- **Rollback:** Revert the added `else if` block; existing code unchanged
- **Evidence:** F-003 (current behavior skips raw), F-004 (comment acknowledges gap)

### PLN-002: MODIFY `MatchResultClass` — Add native groups safety net
- **Target:** `src/core/builder.ts`, lines 219-276 (MatchResultClass constructor)
- **Operation:** MODIFY — add safety net enumeration after existing `groupNames` loop
- **Precondition:** `groupNames` array and `raw.groups` object available in closure
- **Change:** After the existing `for` loop that assigns from `groupNames`, add:
  ```typescript
  // Safety net: copy remaining native groups not already mapped
  if (raw.groups) {
    const groupNamesSet = new Set(groupNames);
    const nativeKeys = Object.keys(raw.groups);
    for (let i = 0; i < nativeKeys.length; i++) {
      const key = nativeKeys[i];
      if (!groupNamesSet.has(key)) {
        this[key] = raw.groups[key];
      }
    }
  }
  ```
- **Verification:** Unit test confirms properties from native groups not in `groupNames` are still assigned
- **Rollback:** Remove the added safety net block
- **Evidence:** F-007 (current assignment only from groupNames), F-014 (native groups work correctly)

### PLN-003: CREATE_TEST — Raw capture type-safety (primary path)
- **Target:** `tests/raw-captures/raw-captures.test.ts`
- **Operation:** CREATE_TEST — new test file with `describe('Raw Captures')` block
- **Test cases:**
  1. `raw<{id:string}>('(?<id>\\d+)')` with matching string -> `result.id === '123'`
  2. Type assertion: `expectTypeOf(...)` verifies compile-time type
- **Dependencies:** PLN-001, PLN-002
- **Precondition:** Both source changes are applied
- **Verification:** `bun test tests/raw-captures/raw-captures.test.ts` succeeds
- **Rollback:** Delete test file
- **Evidence:** F-013 (current failure), F-017 (type-level works)

### PLN-004: CREATE_TEST — Safety net (no generic + generic mismatch)
- **Target:** `tests/raw-captures/raw-captures.test.ts` (same file, additional tests)
- **Operation:** CREATE_TEST — add test cases to existing describe block
- **Test cases:**
  1. `.raw('(?<id>\\d+)')` (no generic) — `result.id === '123'` via safety net
  2. `.raw<{id:string}>('(?<name>\\w+)')` — `result.id === undefined`, `result.name === 'value'` via safety net
- **Dependencies:** PLN-002
- **Precondition:** MatchResultClass safety net is implemented
- **Verification:** `bun test` includes and passes these cases
- **Rollback:** Remove added test cases
- **Evidence:** F-007, INF-002

### PLN-005: CREATE_TEST — Failed match behavior
- **Target:** `tests/raw-captures/raw-captures.test.ts` (same file, additional tests)
- **Operation:** CREATE_TEST — add test cases for failed match scenarios
- **Test cases:**
  1. `.raw<{id:string}>('(?<id>\\d+)')` on non-matching string — `isMatch: false`, `id === undefined`
  2. `.raw<{a:string,b:string}>('(?<a>.)(?<b>.)')` on non-matching string — `a === undefined`, `b === undefined`
- **Dependencies:** PLN-001 (failed match relies on raw capture names in `groupNames`)
- **Precondition:** `_extractCaptureNames()` includes raw capture names
- **Verification:** `bun test` passes
- **Rollback:** Remove added test cases
- **Evidence:** F-007 (failed match path uses groupNames)

### PLN-006: CREATE_TEST — Multiple raw nodes and raw + capture combination
- **Target:** `tests/raw-captures/raw-captures.test.ts` (same file, additional tests)
- **Operation:** CREATE_TEST — add test cases for composite patterns
- **Test cases:**
  1. Sequential `.raw('(?<a>\\d+)').raw('(?<b>\\w+)')` — both `a` and `b` populated
  2. `.capture('c', ...).raw('(?<d>\\d+)')` — both `c` (via capture) and `d` (via raw) populated
- **Dependencies:** PLN-001, PLN-002
- **Precondition:** Both source changes applied
- **Verification:** `bun test` passes
- **Rollback:** Remove added test cases
- **Evidence:** F-018 (edge cases show gap across configurations)

### PLN-007: VERIFY — Full test suite backward compatibility
- **Target:** Repository root
- **Operation:** VERIFY — run full test suite
- **Command:** `bun test --isolate`
- **Dependencies:** PLN-003, PLN-004, PLN-005, PLN-006
- **Precondition:** All source changes applied, all new tests passing
- **Verification:** All tests pass, output includes new raw capture tests
- **Rollback:** N/A (verification step)
- **Evidence:** F-012 (baseline commit)

---

## 6. Test Plan

### Test Architecture
- **Framework:** `bun:test` + `expect-type` (matching existing test patterns)
- **Test directory:** `tests/raw-captures/` (new directory)
- **Test file:** `tests/raw-captures/raw-captures.test.ts`
- **Pattern:** Follow existing conventions — `describe`/`test` blocks, `expect` for runtime, `expectTypeOf` for type-level

### Test Matrix

| Test Case | Scenario | Verification | Depends On |
|-----------|----------|-------------|------------|
| TC-01 | Typed raw capture: `raw<{id:string}>('(?<id>\\d+)')` | `result.id === '123'` | PLN-001, PLN-002 |
| TC-02 | Typed raw capture failing | `result.isMatch === false`, `result.id === undefined` | PLN-001 |
| TC-03 | No generic: `raw('(?<id>\\d+)')` | `result.id === '123'` (safety net) | PLN-002 |
| TC-04 | Generic mismatch: `raw<{id:string}>('(?<name>\\w+)')` | `result.id === undefined`, `result.name === 'value'` | PLN-002 |
| TC-05 | Multiple raw nodes | Both captures populated | PLN-001, PLN-002 |
| TC-06 | Raw + capture combination | Both captures populated | PLN-001, PLN-002 |
| TC-07 | Backward compat: existing tests | All existing tests still pass | All |

### Edge Cases Covered
- Empty raw string (no captures)
- Raw string with no named captures
- Multiple captures in single raw string
- Global flag iteration with raw captures
- `.capture()` + `.raw()` interleaved

---

## 7. Rollback Plan

| Item | Rollback Action | Reverts |
|------|----------------|---------|
| PLN-001 | Revert `else if (node.type === 'raw')` addition | Restoration of original gap behavior |
| PLN-002 | Remove safety net block from `MatchResultClass` | Safety net removed |
| PLN-003..PLN-006 | Delete `tests/raw-captures/raw-captures.test.ts` | All new tests removed |
| PLN-007 | No rollback needed (verification only) | N/A |

**Complete rollback:** `git checkout -- src/core/builder.ts && git clean -fd tests/raw-captures/`
**Verification of rollback:** `bun test --isolate` passes (baseline behavior)

---

## 8. Files Affected

| File | Operation | Lines | Change Summary |
|------|-----------|-------|----------------|
| `src/core/builder.ts` | MODIFY | 132-154 | Add `type: 'raw'` branch in `_extractCaptureNames()` |
| `src/core/builder.ts` | MODIFY | 219-276 | Add safety net after `groupNames` loop in `MatchResultClass` |
| `tests/raw-captures/raw-captures.test.ts` | CREATE | Full file | ~80 lines of tests covering all scenarios |

**No changes to:** `src/core/types.ts`, `src/index.ts`, any other source files

---

## 9. Evidence References

| Evidence | Role | Status |
|----------|------|--------|
| F-001 | Raw() implementation detail | Active |
| F-003 | _extractCaptureNames skips raw | Active |
| F-004 | Comment acknowledges gap | Active |
| F-005 | groupNames from _extractCaptureNames | Active |
| F-007 | MatchResultClass only maps groupNames | Active |
| F-013 | Runtime gap confirmed | Active |
| F-014 | Native groups work correctly | Active |
| F-017 | Type-level works correctly | Active |
| F-018 | All edge cases confirm gap | Active |
| INF-001 | Root cause inference | Active |
| BG-01 | Behavior gap definition | Active |

---

## 10. Gate Decision

| Check | Status |
|-------|--------|
| Approved solution bound | Yes (Option B + M5) |
| All targets covered | Yes (PTGT-001 through PTGT-006) |
| Dependency graph acyclic | Yes |
| Backward compatibility verified | Yes (PLN-007) |
| No semantic changes | Yes |
| All evidence referenced | Yes |
| Rollback defined for each item | Yes |
| Ready for PLAN_CRITIQUE | Yes |

**Gate:** READY_FOR_PLAN_CRITIQUE
**Next state:** PLAN_CRITIQUE
**Transition requires:** Plan critique and human approval

---

*Generated by `t-planner` — Governed Multi-Agent SDLC Orchestrator*
