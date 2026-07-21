# System Model — PROJ-001: Type-Runtime Consistency Gap in `.raw<T>()`

**Status:** DRAFT
**Phase:** SYSTEM_MODEL
**Date:** 2026-07-21
**Modeler:** t-modeler

---

## 1. Model Scope

### Repository
- **Name:** `@fajarnugraha37/ts-rex` v2.0.0
- **Path:** `C:\Users\nugra\workspace\project\.ai-driven-development\rx`
- **Commit:** `3e64905f15d1dab729e1bfea9ac45af55f21356b`
- **Branch:** `main`

### In Scope
- `RegexBuilder.raw<NewCaptures>(str)` method
- `_extractCaptureNames()` — AST node type filtering logic
- `compile()` — execution path (fast path and complex path)
- `MatchResultClass` — runtime property assignment
- Type definitions: `SingleMatch<TCaptures>`, `FailedMatch<TCaptures>`
- Data flow from AST node generation through pattern compilation to runtime MatchResult
- All edge cases: global flag, sticky flag, hasIndices, quantifiers, nesting

### Out of Scope
- `.rawClass()` method
- Other builder methods (`.capture()`, `.group()`, `.or()`, etc.)
- Build-time compilation / unplugin transform
- Performance benchmarking
- Public API signature changes

### Limitations
- Model is based on a single repository snapshot (commit `3e64905f`)
- Only TypeScript source inspected; no alternate implementations
- Model captures deterministic behavior only (all edge cases reproduce identically)

---

## 2. Architecture Overview

TS-Rex is a TypeScript type-safe regular expression builder library. Its architecture consists of three layers:

### Layer 1: Type System (`src/core/types.ts`)
Generics `TCaptures` and `TFlags` track capture group names and regex flags at the type level. Builder methods use type parameter intersections to accumulate capture type information.

### Layer 2: Builder / AST (`src/core/builder.ts`, `src/syntax/*.ts`)
Builder methods transform their parameters into `ASTNode` objects and chain them via `_chain()`, which creates a new `RegexBuilder` instance with the appended node. Each node has a `type` discriminator (e.g., `capture`, `raw`, `literal`).

### Layer 3: Execution Engine (`src/core/builder.ts:160-320`)
`compile()` constructs a native `RegExp` from the AST, then selects between a simple fast path (no named captures, no indices) and a complex path (named captures present and/or indices enabled). The complex path uses `MatchResultClass` to dynamically assign captured group properties.

---

## 3. Components

### 3.1 RegexBuilder<TCaptures, TFlags> (MDL-001)
- **Evidence:** F-001, F-002
- **File:** `src/core/builder.ts:24-27`, `src/core/types.ts:31-41`
- The core builder class. Generic parameter `TCaptures` accumulates capture types across the builder chain via intersection. Generic parameter `TFlags` accumulates flag types.
- Holds `chunks: ASTNode[]` and `_flags: Record<string, boolean>` as instance state.
- Returns new instances from each method (immutable pattern).

### 3.2 ASTNode Interface (MDL-002)
- **Evidence:** F-008
- **File:** `src/core/types.ts:66-77`
- Fields: `type: string`, `value?: string`, `children?: ASTNode[]`, `prefix?: string`, `suffix?: string`
- The `type` field is the discriminator used throughout the system.

### 3.3 `_extractCaptureNames()` (MDL-003)
- **Evidence:** F-003, F-004
- **File:** `src/core/builder.ts:132-154`
- Private method that iterates AST nodes and extracts named capture group names.
- Only processes nodes where `node.type === 'capture'`.
- Does NOT process `node.type === 'raw'`.
- Recurses into `node.children` for nested nodes.
- Source comment (lines 142-147) explicitly acknowledges that raw nodes are skipped because the library cannot reliably parse capture names from raw strings.

### 3.4 `compile()` Method (MDL-004)
- **Evidence:** F-005, F-006, F-007
- **File:** `src/core/builder.ts:160-320`
- Builds pattern string via `_buildPattern()`, computes flags string, constructs `groupNames` from `_extractCaptureNames()`.
- Branches on `groupNames.length === 0 && !hasIndices` to select fast path vs complex path.

### 3.5 MatchResultClass Constructor (MDL-005)
- **Evidence:** F-007
- **File:** `src/core/builder.ts:219-276`
- Internal constructor function (not a class) used in the complex path.
- Receives native `RegExpExecArray | null`.
- Iterates `groupNames` array (captured from outer scope) to assign `this[name] = raw.groups[name]`.
- If `raw.groups` is null, assigns `undefined` for all group names.
- Does NOT dynamically enumerate `raw.groups` -- only names in `groupNames` are assigned.

### 3.6 SingleMatch<TCaptures, TFlags> Type (MDL-006)
- **Evidence:** F-010
- **File:** `src/core/types.ts:85-96`
- Type-level representation: `TCaptures & { isMatch: true; match: string }`.
- Includes all capture types from `TCaptures` via intersection.

### 3.7 FailedMatch<TCaptures, TFlags> Type (MDL-007)
- **File:** `src/core/types.ts:104-116`
- Type-level representation: `{ isMatch: false; match: null } & { [K in keyof TCaptures]: undefined }`.
- Maps all capture keys to `undefined` for failed matches.

---

## 4. AST Node Types

### 4.1 'capture' Node (MDL-013)
- **Evidence:** F-003, F-008
- **File:** `src/syntax/groups.ts:43-50`
- Produced by `.capture(name, ...)` method.
- Structure: `{ type: 'capture', prefix: '(?<name>', suffix: ')', children: [...] }`
- Has explicit `prefix` with the named capture syntax that `_extractCaptureNames()` can parse via regex.

### 4.2 'raw' Node (MDL-014)
- **Evidence:** F-001
- **File:** `src/core/builder.ts:65-69`
- Produced by `.raw<NewCaptures>(str)` method.
- Structure: `{ type: 'raw', value: str }`
- NO `children`, NO `prefix`, NO `suffix`.
- The raw string `value` contains the user's arbitrarily complex regex fragment.

---

## 5. Execution Path

### 5.1 Entry: `.raw<NewCaptures>(str)` Call
1. User calls `builder.raw<{id: string}>('(?<id>\\d+)')`.
2. TypeScript resolves the return type: `RegexBuilder<TCaptures & { id: string }, TFlags>`.
3. Implementation calls `this._chain<TCaptures & { id: string }, TFlags>({ type: 'raw', value: '(?<id>\\d+)' })`.
4. `_chain()` creates a new `RegexBuilder` instance with the appended `raw` AST node.

### 5.2 Type Inference Path (AB-01)
1. Evidence: F-001, F-002, F-017
2. The `NewCaptures` generic parameter is intersected with `TCaptures`: `TCaptures & NewCaptures`.
3. This intersection flows through `_chain()` into the new `RegexBuilder` type parameter.
4. `SingleMatch<TCaptures, TFlags>` includes all capture keys from the merged type.
5. TypeScript type assertions confirm correct type-level behavior (F-017).

### 5.3 Compilation Path
1. User calls `.compile()`.
2. `_buildPattern()` serializes all AST nodes to a pattern string. For `raw` nodes, it uses `node.value` directly.
3. `_extractCaptureNames()` iterates AST nodes:
   - For `capture` nodes: extracts name from prefix, pushes to `names[]`.
   - For `raw` nodes: SKIPS entirely (no `type === 'raw'` handling).
   - Recurses into children (raw nodes have no children).
4. `groupNames = Array.from(new Set(names))` -- raw captures are ABSENT.
5. Branch decision:
   - If `groupNames.length === 0 && !hasIndices`: Fast path.
   - Otherwise: Complex path.

### 5.4 Fast Path Execution (AB-04)
- **Evidence:** F-006
- Returns `{ isMatch: true, match: match[0] }` or `{ isMatch: false, match: null }`.
- No capture group properties are included.
- Since raw-declared captures never enter `groupNames`, ALL patterns using only `.raw()` for captures take the fast path when no other named captures exist and `hasIndices` is not set.

### 5.5 Complex Path Execution (AB-05)
- **Evidence:** F-007
- `MatchResultClass` constructor receives the native `RegExpExecArray`.
- Iterates `groupNames` (which excludes raw captures).
- For each name: `this[name] = raw.groups[name]`.
- Raw captures declared via generic are NEVER assigned.
- **Result:** `result.id` is `undefined` even though TypeScript claims it is `string`.

### 5.6 Native RegExp Correctness (AB-07)
- **Evidence:** F-014
- Native `RegExp.exec()` correctly captures groups from the pattern string including raw-injected groups.
- `match.groups.id` correctly contains the captured value.
- The issue is ONLY in TS-Rex's MatchResultClass which does not copy all `raw.groups` properties.

---

## 6. Data Flow

### 6.1 Capture Name Flow (MDL-026)
```
.raw<{id:string}>('(?<id>\\d+)')
    -> ASTNode { type: 'raw', value: '(?<id>\\d+)' }
    -> appended to RegexBuilder.chunks[]
    -> compile() calls _extractCaptureNames(chunks)
       -> node.type === 'raw' --> SKIP
    -> groupNames = [] (raw capture "id" NOT extracted)
    -> MatchResultClass iterates groupNames --> "id" NOT assigned
```

Compare with `.capture()`:
```
.capture('id', ...)
    -> ASTNode { type: 'capture', prefix: '(?<id>', suffix: ')', children: [...] }
    -> appended to RegexBuilder.chunks[]
    -> compile() calls _extractCaptureNames(chunks)
       -> node.type === 'capture' --> match prefix --> extract "id"
    -> groupNames = ['id']
    -> MatchResultClass iterates groupNames --> this.id = raw.groups.id
```

### 6.2 Capture Value Flow (MDL-027)
```
Native RegExp.exec(str)
    -> RegExpExecArray { 0: '...', groups: { id: '123', ... } }
    -> MatchResultClass receives the array
    -> For each name in groupNames: this[name] = raw.groups[name]
    -> raw-declared captures omitted because names not in groupNames
    -> Native groups object has all data, but TS-Rex abstraction does not expose it
```

### 6.3 Type Parameter Flow (MDL-028)
```
.raw<{id: string}>('...')
    -> _chain<TCaptures & {id: string}, TFlags>(rawNode)
    -> new RegexBuilder<TCaptures & {id: string}, TFlags>(...)
    -> .compile() --> CompiledRegex<TCaptures & {id: string}, TFlags>
    -> .exec() --> MatchResult<TCaptures & {id: string}, TFlags>
    -> SingleMatch includes: { id: string; isMatch: true; match: string }
```

---

## 7. Actual Behavior

| ID | Behavior | Evidence | Confidence |
|----|----------|----------|------------|
| AB-01 | TypeScript type inference correctly merges NewCaptures into TCaptures via intersection | F-001, F-002, F-017 | FACT_BACKED |
| AB-02 | _extractCaptureNames() only processes type=capture nodes, ignoring type=raw | F-003, F-004 | FACT_BACKED |
| AB-03 | compile() builds groupNames solely from _extractCaptureNames() output | F-005 | FACT_BACKED |
| AB-04 | When groupNames empty and no hasIndices, fast path returns only {isMatch, match} | F-006 | FACT_BACKED |
| AB-05 | When complex path, MatchResultClass assigns only names present in groupNames | F-007 | FACT_BACKED |
| AB-06 | Runtime MatchResult from .raw<T>() does NOT contain declared capture properties | F-013, F-015, F-018 | FACT_BACKED |
| AB-07 | Native RegExp.exec() correctly captures groups from raw strings | F-014 | FACT_BACKED |
| AB-08 | Raw capture properties absent across all tested configurations | F-018 | FACT_BACKED |
| AB-09 | Existing tests only verify raw pattern output, never runtime capture accessibility | F-011 | FACT_BACKED |
| AB-10 | _test_addCapture shows same pattern: type-only capture registration without runtime effect | F-016 | FACT_BACKED |

---

## 8. Intended Behavior

| ID | Behavior | Source | Confidence |
|----|----------|--------|------------|
| IB-01 | Each key declared in NewCaptures should appear as a property in .exec() result | Problem alignment | APPROVED |
| IB-02 | Property value should be string (not undefined) when isMatch: true | Problem alignment | APPROVED |
| IB-03 | TypeScript type should match runtime structure (consistency) | Problem alignment | APPROVED |

---

## 9. Behavior Gap

### BG-01: Type-Runtime Consistency Gap

**Type-level (ACTUAL):** `result` has type `{ id: string; isMatch: true; match: string }`.
**Runtime (ACTUAL):** `result` has own properties `['isMatch', 'match']` only; `result.id === undefined`.
**Intended:** `result` should have own property `id` with a `string` value.

**Root cause chain:**
1. `.raw<T>()` registers captures only at the type level (via `TCaptures & NewCaptures` intersection).
2. `_extractCaptureNames()` does not process `raw` AST nodes.
3. Raw-declared capture names never enter `groupNames`.
4. `MatchResultClass` only assigns properties from `groupNames`.
5. Therefore, raw-declared captures are absent at runtime despite being correctly typed.

**Evidence:** INF-001 (inference backed by F-001, F-002, F-003, F-005, F-006, F-007, F-013, F-017)
**Confidence:** HIGH
**Falsification condition:** A test where `result.id` is defined after using `.raw<{id: string}>()`.

---

## 10. Invariants

### INV-01: AST Node Type Determines Extraction Behavior
- **Statement:** `_extractCaptureNames()` behavior is determined exclusively by `node.type === 'capture'`. No other node types trigger capture name extraction.
- **Scope:** `_extractCaptureNames()` in `src/core/builder.ts:132-154`
- **Enforcement:** Hard-coded conditional check
- **Hardness:** HARD

### INV-02: groupNames Completeness Drives MatchResult Completeness
- **Statement:** Every named capture property assigned in `MatchResultClass` is drawn from `groupNames`. No other source of runtime capture properties exists in the TS-Rex abstraction.
- **Scope:** `MatchResultClass` at `src/core/builder.ts:219-276`
- **Enforcement:** The `for` loop is the only property assignment mechanism for captures
- **Hardness:** HARD

### INV-03: Raw String Opacity
- **Statement:** The library does not parse raw string content to extract capture group names. Raw strings are opaque values.
- **Scope:** `_extractCaptureNames()` at `src/core/builder.ts:132-154`
- **Enforcement:** Source comment documents this as explicit design decision
- **Hardness:** SOFT (could be changed but would require regex parsing)

### INV-04: Type-Runtime Decoupling for Raw Nodes
- **Statement:** Type-level capture information (via generics) and runtime capture behavior (via AST processing) are decoupled for raw nodes.
- **Scope:** Entire `.raw<T>()` flow
- **Enforcement:** Architectural -- no mechanism synchronizes type-level declarations with runtime extraction for raw nodes
- **Consequence:** CONSISTENCY GAP (this is the root cause)
- **Hardness:** HARD

---

## 11. Model Consistency

### Cross-File Consistency
- Type definitions in `types.ts` declare `SingleMatch<TCaptures>` as including all `TCaptures` properties.
- `builder.ts:65-69` correctly produces the `TCaptures & NewCaptures` type.
- `builder.ts:132-154` only processes `capture` nodes, consistent with AST structure.
- `builder.ts:219-276` correctly assigns from `groupNames`. Deterministic and consistent.

### Evidence Consistency
- All 18 facts and 2 inferences from the evidence ledger are mutually consistent.
- No conflicts exist between evidence records.
- Runtime tests (F-013, F-015, F-018) consistently demonstrate the gap across 14 test scenarios.

### Known Limitations
- Model is based on a single library version (v2.0.0) at a single commit.
- Internal `_test_addCapture` shows the same pattern but is not part of the public API.
- The model does not cover proxy or getter fallback mechanisms as none were found.
- The model does not analyze other TypeScript type-testing scenarios beyond evidence coverage.

---

## 12. Assumptions

No assumptions were required for this model. All material claims are FACT_BACKED (18 facts) or INFERENCE_BACKED (2 inferences). The evidence ledger has 0 assumptions.

---

## 13. Falsification Conditions

1. A runtime test where `.raw<{id: string}>('(?<id>\\d+)')` produces `result.id` as a defined string.
2. Evidence that `_extractCaptureNames()` does process `raw` nodes in a different code path.
3. A code path in `MatchResultClass` that dynamically assigns all properties from `raw.groups` outside the `groupNames` iteration.
4. Evidence of a proxy or getter mechanism that lazily resolves raw captures.

---

*Generated by `t-modeler` -- Governed Multi-Agent SDLC Orchestrator*
