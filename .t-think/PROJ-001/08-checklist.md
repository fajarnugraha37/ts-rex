# Atomic Implementation Checklist -- PROJ-001: Closing the Type-Runtime Gap for .raw<T>()

**Status:** DRAFT  
**Phase:** IMPLEMENTATION_CHECKLIST  
**Date:** 2026-07-21  
**Builder:** t-planner (checklist-builder skill)  
**Source Plan:** 07-implementation-plan.md (7 plan items: PLN-001 to PLN-007)  
**Approved Solution:** Option B + M5 (Copy native match.groups + parse raw strings)

---

## 1. Executive Summary

This checklist transforms the approved implementation plan (7 plan items) into 7 atomic, dependency-aware, test-bound, and rollback-bound checklist items. Each CHK-* item maps 1:1 to a PLN-* item.

### Checklist Overview

| CHK-ID | Plan Source | Operation | Target | Lines |
|--------|-------------|-----------|--------|-------|
| CHK-001 | PLN-001 | MODIFY | src/core/builder.ts -- _extractCaptureNames() | 132-154 |
| CHK-002 | PLN-002 | MODIFY | src/core/builder.ts -- MatchResultClass constructor | 226-235 |
| CHK-003 | PLN-003 | CREATE_TEST | tests/raw-captures/raw-captures.test.ts -- typed raw | New file |
| CHK-004 | PLN-004 | CREATE_TEST | Same file -- no-generic + generic-mismatch | Same file |
| CHK-005 | PLN-005 | CREATE_TEST | Same file -- failed match | Same file |
| CHK-006 | PLN-006 | CREATE_TEST | Same file -- multi-raw + raw+capture composite | Same file |
| CHK-007 | PLN-007 | VERIFY | Repository root -- full suite | N/A |

### Key Change Summary

1. **Change 1 (CHK-001):** Add type:raw branch in _extractCaptureNames() to parse capture names from raw string values using regex. This makes raw-declared capture names flow into groupNames and then into MatchResultClass assignment.

2. **Change 2 (CHK-002):** Add safety net copy in MatchResultClass constructor after the existing groupNames loop. Enumerate Object.keys(raw.groups) and copy properties not already in groupNames. Catches generic-omitted or generic-mismatch scenarios.

3. **Tests (CHK-003 through CHK-006):** 9 test scenarios across 4 test items in tests/raw-captures/raw-captures.test.ts covering primary path, no-generic, generic-mismatch, failed match, multiple raw, and raw+capture combination.

4. **Verification (CHK-007):** Full test suite pass confirming backward compatibility.

---

## 2. Dependency Graph and Execution Order

`	ext
Batch 0 (parallel):
  CHK-001 (MODIFY _extractCaptureNames)
  CHK-002 (MODIFY MatchResultClass)

Batch 1 (parallel):
  CHK-004 --- depends on CHK-002
  CHK-005 --- depends on CHK-001

Batch 2 (parallel):
  CHK-003 --- depends on CHK-001 + CHK-002
  CHK-006 --- depends on CHK-001 + CHK-002

Batch 3 (single):
  CHK-007 --- depends on CHK-003 + CHK-004 + CHK-005 + CHK-006
`

**Sequential topological order:** CHK-001 -> CHK-002 -> CHK-005 -> CHK-004 -> CHK-003 -> CHK-006 -> CHK-007

---

## 3. Detailed Checklist Items

### CHK-001: MODIFY _extractCaptureNames() -- Add raw node parsing

| Field | Value |
|-------|-------|
| **Plan source** | PLN-001 |
| **Operation type** | MODIFY |
| **Target file** | src/core/builder.ts |
| **Target lines** | 132-154 (insert after line 141, before comment) |
| **Preconditions** | 1. Existing _extractCaptureNames() handles capture nodes correctly (F-003) 2. ASTNode type raw has value property (F-001) 3. Function returns string[] array |
| **Verification criteria** | 1. Raw capture names appear in MatchResult as own properties 2. raw<{id:string}>('(?<id>\\d+)') produces result with id property 3. No regression for existing capture nodes 4. All existing tests still pass |
| **Rollback steps** | 1. Remove the added else-if branch 2. Restore original comment block 3. Verify with bun test --isolate |
| **Evidence refs** | F-003 (skips raw), F-004 (comment acknowledges gap), F-001 (raw AST structure) |

**Code diff sketch:**
`diff
       if (node.type === 'capture') {
         // ... existing logic ...
       }
+      else if (node.type === 'raw' && node.value) {
+        const rawCaptureRe = /\(\?<([a-zA-Z_][a-zA-Z0-9_]*)>/g;
+        let m;
+        while ((m = rawCaptureRe.exec(node.value)) !== null) {
+          names.push(m[1]);
+        }
+      }
`

**Risk:** LOW. Adds a new branch only for type:raw nodes.

---

### CHK-002: MODIFY MatchResultClass -- Add native groups safety net

| Field | Value |
|-------|-------|
| **Plan source** | PLN-002 |
| **Operation type** | MODIFY |
| **Target file** | src/core/builder.ts |
| **Target lines** | 226-235 (inside if(raw.groups), after groupNames loop) |
| **Preconditions** | 1. MatchResultClass assigns from groupNames (F-007) 2. Native RegExp.exec() populates match.groups (F-014) 3. groupNames and raw.groups in closure |
| **Verification criteria** | 1. Unmapped native groups assigned as own properties 2. No duplicate key overwrites 3. raw() without generic populates captures via safety net 4. Generic mismatch: undeclared captured populated, declared one undefined |
| **Rollback steps** | 1. Remove safety net block 2. Restore original logic 3. Verify with bun test --isolate |
| **Evidence refs** | F-007 (only groupNames mapped), F-014 (native groups work) |

**Code diff sketch:**
`diff
       if (raw.groups) {
         for (let i = 0; i < groupNames.length; i++) {
           const name = groupNames[i];
           this[name] = raw.groups[name];
         }
+        // Safety net: copy remaining native groups not already mapped
+        const groupNamesSet = new Set(groupNames);
+        const nativeKeys = Object.keys(raw.groups);
+        for (let i = 0; i < nativeKeys.length; i++) {
+          const key = nativeKeys[i];
+          if (!groupNamesSet.has(key)) {
+            this[key] = raw.groups[key];
+          }
+        }
       } else {
         for (let i = 0; i < groupNames.length; i++) {
           this[groupNames[i]] = undefined;
         }
       }
`

**Risk:** LOW. Set ensures no double-assignment.

---

### CHK-003: CREATE_TEST -- Typed raw captures at runtime (primary path)

| Field | Value |
|-------|-------|
| **Plan source** | PLN-003 |
| **Operation type** | CREATE_TEST |
| **Target file** | tests/raw-captures/raw-captures.test.ts |
| **Target lines** | 1-80 (new file) |
| **Preconditions** | 1. CHK-001 applied 2. CHK-002 applied |
| **Verification criteria** | 1. bun test tests/raw-captures/raw-captures.test.ts passes 2. raw<{id:string}>('(?<id>\\d+)') on matching input returns result.id === '123' 3. Type assertion: expectTypeOf(result.id).toEqualTypeOf<string>() 4. result.isMatch === true, result.match === 'user123' |
| **Rollback steps** | 1. Delete tests/raw-captures/ directory 2. Verify remaining tests still pass |
| **Evidence refs** | F-013 (current failure), F-017 (type-level works) |

**Test code:**
`	ypescript
import { expect, test, describe } from 'bun:test';
import { expectTypeOf } from 'expect-type';
import { rx } from '../../src/index';

describe('Raw Captures', () => {
  test('typed raw capture works at runtime (primary path)', () => {
    const result = rx()
      .raw<{ id: string }>('(?<id>\\d+)')
      .compile()
      .exec('user123')!;
    
    expect(result.isMatch).toBe(true);
    expect(result.match).toBe('user123');
    expect(result.id).toBe('123');
    expectTypeOf(result.id).toEqualTypeOf<string>();
  });
`

**Risk:** LOW. New test file, no source changes.

---

### CHK-004: CREATE_TEST -- Safety net: no-generic and generic-mismatch

| Field | Value |
|-------|-------|
| **Plan source** | PLN-004 |
| **Operation type** | CREATE_TEST |
| **Target file** | tests/raw-captures/raw-captures.test.ts |
| **Target lines** | Same file (additional test blocks) |
| **Preconditions** | 1. CHK-002 applied (safety net in MatchResultClass) |
| **Verification criteria** | 1. raw() without generic returns result.id === '42' (safety net) 2. raw<{id:string}>('(?<name>\\w+)') generic mismatch: id undefined, name populated 3. Both tests pass with bun test |
| **Rollback steps** | 1. Remove the two safety-net test cases 2. Verify remaining tests still pass |
| **Evidence refs** | F-007, INF-002 |

**Test code (additions):**
`	ypescript
test('raw() without generic populates captures via safety net', () => {
  const result = rx()
    .raw('(?<id>\\d+)')
    .compile()
    .exec('item42')!;

  expect(result.isMatch).toBe(true);
  expect(result.id).toBe('42');
});

test('generic mismatch: declared type and actual raw capture differ', () => {
  const result = rx()
    .raw<{ id: string }>('(?<name>\\w+)')
    .compile()
    .exec('hello')!;

  expect(result.isMatch).toBe(true);
  expect((result as any).id).toBeUndefined();
  expect((result as any).name).toBe('hello');
});
`

**Risk:** LOW. New test cases only.

---

### CHK-005: CREATE_TEST -- Failed match, raw captures undefined

| Field | Value |
|-------|-------|
| **Plan source** | PLN-005 |
| **Operation type** | CREATE_TEST |
| **Target file** | tests/raw-captures/raw-captures.test.ts |
| **Target lines** | Same file (additional test blocks) |
| **Preconditions** | 1. CHK-001 applied (raw capture names in groupNames for failed-match path) |
| **Verification criteria** | 1. Failed match returns isMatch: false, match: null 2. Single raw-declared capture undefined on failure 3. Multiple raw captures all undefined on failure |
| **Rollback steps** | 1. Remove the failed-match test cases 2. Verify remaining tests still pass |
| **Evidence refs** | F-007, T-02 |

**Test code (additions):**
`	ypescript
test('failed match: raw-declared captures are undefined', () => {
  const result = rx()
    .raw<{ id: string }>('(?<id>\\d+)')
    .compile()
    .exec('abc');  // non-matching (letters, not digits)

  expect(result.isMatch).toBe(false);
  expect(result.match).toBeNull();
  expect((result as any).id).toBeUndefined();
});

test('failed match: multiple raw captures all undefined', () => {
  const result = rx()
    .raw<{ a: string; b: string }>('(?<a>.)(?<b>.)')
    .compile()
    .exec('');  // empty string -- no match

  expect(result.isMatch).toBe(false);
  expect((result as any).a).toBeUndefined();
  expect((result as any).b).toBeUndefined();
});
`

**Risk:** LOW. New test cases only.

---

### CHK-006: CREATE_TEST -- Multiple raw + raw+capture composite

| Field | Value |
|-------|-------|
| **Plan source** | PLN-006 |
| **Operation type** | CREATE_TEST |
| **Target file** | tests/raw-captures/raw-captures.test.ts |
| **Target lines** | Same file (additional test blocks) |
| **Preconditions** | 1. CHK-001 applied 2. CHK-002 applied |
| **Verification criteria** | 1. Multiple raw nodes both populate captures 2. capture() + raw() combination both populate 3. Global flag with raw captures per match |
| **Rollback steps** | 1. Remove the composite test cases 2. Verify remaining tests still pass |
| **Evidence refs** | F-018 |

**Test code (additions):**
`	ypescript
test('multiple raw nodes both populate captures', () => {
  const result = rx()
    .raw<{ a: string; b: string }>('(?<a>\\d+)')
    .raw('(?<b>\\w+)')
    .compile()
    .exec('42hello')!;

  expect(result.isMatch).toBe(true);
  expect((result as any).a).toBe('42');
  expect((result as any).b).toBe('hello');
});

test('capture() + raw() combination both populated', () => {
  const result = rx()
    .capture('c', rx().literal('sep'))
    .raw<{ d: string }>('(?<d>\\d+)')
    .compile()
    .exec('sep99')!;

  expect(result.isMatch).toBe(true);
  expect(result.c).toBe('sep');
  expect((result as any).d).toBe('99');
});

test('global flag with raw captures works per match', () => {
  const matches = [...rx()
    .raw<{ x: string }>('(?<x>\\d)')
    .compile()
    .exec('a1b2c3')!];

  expect(matches).toHaveLength(3);
  expect(matches[0].x).toBe('1');
  expect(matches[2].x).toBe('3');
});
`

**Risk:** LOW. New test cases only.

---

### CHK-007: VERIFY -- Full test suite backward compatibility

| Field | Value |
|-------|-------|
| **Plan source** | PLN-007 |
| **Operation type** | VERIFY |
| **Target file** | Repository root (no file change) |
| **Target lines** | N/A |
| **Preconditions** | 1. CHK-001, CHK-002 applied (source changes) 2. CHK-003 through CHK-006 passing |
| **Verification criteria** | 1. bun test --isolate exits with code 0 2. All existing test files still pass 3. New raw capture tests appear in output and pass 4. No test output regressions |
| **Rollback steps** | N/A -- verification step only. If fails, roll back individual CHK items. |
| **Evidence refs** | F-012 (baseline commit) |

**Command:** bun test --isolate

**Risk:** NONE (verification only)

---

## 4. Test Architecture

### Test File Structure
- File: tests/raw-captures/raw-captures.test.ts
- Framework: bun:test + expect-type
- Pattern: Import from bun:test and expect-type, use rx() builder
- Describe block: describe('Raw Captures') wrapping all test cases

### Test Coverage Matrix

| Test Case | CHK Source | Scenario | Expected |
|-----------|-----------|----------|----------|
| TC-01 | CHK-003 | Typed raw: raw<{id:string}>('(?<id>\\d+)') | result.id === '123' |
| TC-02 | CHK-005 | Typed raw on non-matching input | isMatch: false, id: undefined |
| TC-03 | CHK-004 | No generic: raw('(?<id>\\d+)') | result.id === '42' (safety net) |
| TC-04 | CHK-004 | Generic mismatch: raw<{id:string}>('(?<name>\\w+)') | id: undefined, name: 'hello' |
| TC-05 | CHK-006 | Multiple raw nodes | Both a and b populated |
| TC-06 | CHK-006 | Raw + capture combination | Both c and d populated |
| TC-07 | CHK-006 | Global flag with raw captures | Per-match iteration works |
| TC-08 | CHK-005 | Multiple raw captures on failure | All undefined |
| TC-09 | CHK-007 | Backward compat: existing tests | All pass |

---

## 5. Rollback Plan

| CHK-ID | Rollback Action | Risk |
|--------|----------------|------|
| CHK-001 | Revert added else-if branch from _extractCaptureNames() | LOW |
| CHK-002 | Remove safety net block from MatchResultClass constructor | LOW |
| CHK-003 | Remove typed raw test case from file | LOW |
| CHK-004 | Remove safety net test cases | LOW |
| CHK-005 | Remove failed match test cases | LOW |
| CHK-006 | Remove composite test cases | LOW |
| CHK-007 | N/A -- verification only | NONE |

**Complete rollback:**
`	ext
git checkout -- src/core/builder.ts && git clean -fd tests/raw-captures/
`

**Rollback verification:** bun test --isolate passes (baseline restored)

---

## 6. Gate Decision

| Check | Status |
|-------|--------|
| Approved solution bound | Yes (Option B + M5) |
| 1:1 mapping from plan items | Yes (7 PLN -> 7 CHK) |
| All verification criteria defined | Yes |
| All rollback steps defined | Yes |
| Dependency graph acyclic | Yes |
| Test scenarios cover all PTGTs | Yes (PTGT-001 through PTGT-006) |
| No source change in checklist builder | Yes |
| All evidence referenced | Yes |
| **Gate** | **READY_FOR_CHECKLIST_CRITIQUE** |
| **Next state** | CHECKLIST_CRITIQUE |

---

*Generated by t-planner (checklist-builder skill) -- Governed Multi-Agent SDLC Orchestrator*
