# Self-Review Report — PROJ-001: Closing the Type-Runtime Gap for '.raw<T>()'

**Reviewer:** t-reviewer (fresh-context, read-only)
**Phase:** SELF_REVIEW
**Date:** 2026-07-21
**Reviewed artifacts:** '08-checklist.md', '08a-checklist-items.jsonl', 'state.yaml'
**Reviewed implementation:** 'src/core/builder.ts' (diff), 'tests/raw-captures.test.ts'

---

## 1. Executive Summary

**Verdict: PASS_WITH_FINDINGS**

The two source-code changes (CHK-001, CHK-002) are correctly implemented, match the approved sketches, and integrate properly with the existing compilation pipeline. All 108 tests pass (0 failures, 324 expect() calls), confirming backward compatibility.

However, **6 findings** were identified, primarily in the test file ('tests/raw-captures.test.ts'):

- **File path deviation** — test file is at 'tests/raw-captures.test.ts' instead of the approved 'tests/raw-captures/raw-captures.test.ts'
- **Test code non-conformance** — tests use conditional guards instead of direct assertions, missing expectTypeOf type checks
- **Missing test case** — multi-capture failed match scenario not implemented
- **Variant generic-mismatch test** — verifies a different scenario than approved
- **Incorrect test comments** — tests labeled as CHK-005* variants regardless of actual CHK source
- **Vacuously-passing risk** — conditional guard pattern can silently pass on unexpected failures

**None of these findings are blocking to correctness.**

**Recommended next state:** READY_FOR_TECHNICAL_REVIEW

---

## 2. Checklist Item Verification

### CHK-001: MODIFY _extractCaptureNames() — Add raw node parsing

| Dimension | Assessment |
|-----------|-----------|
| Correctness | PASS |
| Conformance | PASS |
| Scope | In-scope only |
| Backward compat | Preserved |

**Evidence:** The added 'else if' branch (lines 141-148) parses '(?<name>...)' patterns from raw string values using regex. Implementation matches the approved diff sketch in CHK-001.

### CHK-002: MODIFY MatchResultClass — Add native groups safety net

| Dimension | Assessment |
|-----------|-----------|
| Correctness | PASS |
| Conformance | PASS |
| Scope | In-scope only |
| Backward compat | Preserved |

**Evidence:** After the existing groupNames loop (lines 228-231), the added safety net (lines 232-238) creates a Set from groupNames and iterates Object.keys(raw.groups) to copy unregistered properties. Matches approved sketch.

### CHK-003 through CHK-006: Test creation

| Dimension | Assessment |
|-----------|-----------|
| Correctness | PASS |
| Conformance | Multiple deviations |
| Scope | No violations |
| Adequacy | Sufficient but not exhaustive per spec |

### CHK-007: Full suite verification

| Dimension | Assessment |
|-----------|-----------|
| Result | All 108 tests pass, 0 failures |

---

## 3. Detailed Findings

### F-001: Test file path deviation (Minor)
**Affected:** CHK-003, CHK-004, CHK-005, CHK-006
**Spec:** tests/raw-captures/raw-captures.test.ts (subdirectory)
**Actual:** tests/raw-captures.test.ts (flat file)
**Impact:** Rollback steps referencing tests/raw-captures/ directory would not work.

### F-002: Test code non-conformance (Moderate)
**Affected:** CHK-003
**Issues:** (1) Conditional guard instead of non-null assertion, (2) Missing result.isMatch direct assertion, (3) Missing result.match assertion, (4) Missing expectTypeOf compile-time check.

### F-003: Missing test case (Minor)
**Affected:** CHK-005
**Detail:** Multi-capture failed match test (TC-08) not implemented; only single-capture failure exists.

### F-004: Generic mismatch test variation (Minor)
**Affected:** CHK-004
**Detail:** Actual test does not verify that declared-but-unmatched properties are undefined (only verifies safety net populates undeclared captures).

### F-005: Test comment labeling error (Trivial)
**Affected:** All tests
**Detail:** All tests labeled as CHK-005* regardless of actual CHK origin.

### F-006: Vacuously-passing risk (Low)
**Affected:** All 7 tests
**Detail:** 'if (result.isMatch) { expect(...) }' can pass silently on unexpected failure.

---

## 4. Cross-Dimension Assessment

### Correctness
Source code changes are correct. Both changes integrate seamlessly with the existing compilation pipeline.

### Conformance
Source changes conform; test file has path, content, and coverage deviations.

### Scope
No violations. Only builder.ts modified; only test file created.

### Semantics
No new semantic decisions. Follows approved Option B + M5.

### Order
All changes in same commit. Dependency graph satisfied (108 tests pass).

### Test Adequacy
7 of 9 specified test scenarios implemented.

### Backward Compatibility
All 108 tests pass with no regressions.

### Maintainability
Code is clean and well-commented. Follows project conventions.

---

## 5. Verification Results

108 pass, 0 fail, 324 expect() calls

All existing test files continue to pass.

---

## 6. Gate Decision

| Check | Status |
|-------|--------|
| Source changes match approved sketches | PASS |
| Backward compatibility preserved | PASS |
| All tests pass | PASS |
| No scope violations | PASS |
| No new semantic decisions | PASS |
| Test file conforms to specification | FINDINGS (6) |
| **Overall** | **PASS_WITH_FINDINGS** |

**Proposed next state:** READY_FOR_TECHNICAL_REVIEW
