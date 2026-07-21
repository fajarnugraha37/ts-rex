# Investigation Log — INV-PROJ-001

**Date:** 2026-07-21
**Investigator:** t-investigator (deepseek-v4-flash-free)
**Status:** COMPLETE

---

## 1. Bootstrap

| Property | Value |
|----------|-------|
| Repository | @fajarnugraha37/ts-rex |
| Path | C:\Users\nugra\workspace\project\.ai-driven-development\rx |
| Commit | 3e64905f15d1dab729e1bfea9ac45af55f21356b |
| Branch | main |
| Working tree | Clean (unstaged: .t-think/ artifacts only) |
| Runtime | Bun 1.3.14 |
| Test framework | bun test + expect-type |
| Dependencies | Installed (227 packages) |
| Baseline tests | 101/101 pass |

---

## 2. Investigation Objectives Summary

### OBJ-1: Reproduce behavior of .raw\<T\>()

**Type definition** (types.ts:53-55):
- Signature: \aw<NewCaptures extends Record<string, unknown> = Record<string, never>>(str: string): RegexBuilder<TCaptures & NewCaptures, TFlags>\

**Implementation** (builder.ts:65-69):
- Calls \	his._chain<TCaptures & NewCaptures, TFlags>({ type: 'raw', value: str })\
- AST node: \{ type: 'raw', value: str }\ — no children, no prefix, no suffix

**Type merge**: \NewCaptures\ intersected with \TCaptures\ via \TCaptures & NewCaptures\

### OBJ-2: Trace _extractCaptureNames()

**Implementation** (builder.ts:132-154):
- Iterates over \
odes\ array
- Only processes nodes with \	ype === 'capture'\
- Extracts capture name from \
ode.prefix\ via regex: \/^\(\?<([a-zA-Z0-9_]+)>/\
- Does NOT handle \	ype === 'raw'\ — an explicit comment (lines 142-147) acknowledges this
- Recurses into \
ode.children\ for nested nodes, but raw nodes have no children

**Key finding**: Raw-declared captures are NEVER extracted into the \groupNames\ array.

### OBJ-3: Trace compile() execution path

**groupNames computation** (builder.ts:171):
- \const groupNames = Array.from(new Set(this._extractCaptureNames(this.chunks)));\
- Raw captures are absent from this list

**Fast path** (builder.ts:173, 179-212):
- If \groupNames.length === 0 && !hasIndices\, returns simple POJO: \{ isMatch: true, match: match[0] }\
- No capture group properties are included

**Complex path** (builder.ts:213-312):
- \MatchResultClass\ constructor (lines 219-276) assigns only names in \groupNames\
- For each name, assigns \	his[name] = raw.groups[name]\
- Captures from raw nodes are NOT assigned because they're not in \groupNames\

**Root cause confirmed**: The gap exists because:
1. \_extractCaptureNames\ only extracts from 'capture' AST nodes
2. \aw()\ produces 'raw' AST nodes which are ignored
3. \MatchResultClass\ only iterates the extracted \groupNames\

### OBJ-4: Verify with tests

**Existing tests**: Only one test for raw() exists (syntax.test.ts:112-115) and it only checks pattern output, not runtime capture behavior.

**Verification tests created** (in .t-think/PROJ-001/):
- \aw-capture-verification.test.ts\ — 9 tests, all pass
- \dge-cases.test.ts\ — 5 tests, all pass
- \	ype-check.ts\ — type-level verification

**Critical test result**:
\\\
rx().raw<{id: string}>('(?<id>\\\d+)').compile().exec('user123')
// Runtime result: { isMatch: true, match: '123' }
// result.id: undefined
// Object.keys(result): ['isMatch', 'match']
// TypeScript type says: { id: string; isMatch: true; match: string }
\\\

### OBJ-5: Document the contract

**Intended public contract** (from problem alignment):
- Each key declared in \NewCaptures\ should appear as a property in \.exec()\ result with type \string\
- This is the "consistency" definition accepted by the human requester

**Actual behavior**:
- Type inference: ✅ Captures correctly merged via \TCaptures & NewCaptures\ intersection
- Runtime MatchResult: ❌ Captures NOT populated as own properties
- Native RegExp: ✅ Correctly captures groups (confirmed via \match.groups\)

**Known limitation** (from source comment at builder.ts:142-147):
- The code explicitly states it cannot reliably extract capture names from raw strings without parsing

### OBJ-6: Edge cases

All edge cases tested, all show the same gap:
- raw inside quantifiers → captures missing
- raw inside groups → captures missing
- raw with global → captures missing in each iteration
- raw with sticky → captures missing
- raw with hasIndices (complex path) → captures missing
- Multiple raw nodes → captures missing
- Nested capture inside raw → outer capture present, inner raw capture missing
- raw without generic → consistent (no captures anywhere)

---

## 3. Evidence Coverage

| Dimension | Status | Key Evidence |
|-----------|--------|-------------|
| EXECUTION_PATH | COVERED | E001, E003-E007, E023 |
| TYPE_SYSTEM | COVERED | E002, E010, E017 |
| TESTS_AND_CONTRACTS | COVERED | E011, E013-E016, E020 |
| COMPATIBILITY | COVERED | E018, E019 |

---

## 4. Evidence Statistics

- Total evidence records: 23
- FACTS: 21
- INFERENCES: 2
- ASSUMPTIONS: 0
- UNKNOWNS: 0
- CONFLICTS: 0

- BLOCKING unknowns: 0
- Unresolved conflicts: 0

---

## 5. Key Files Inspected

| File | Lines | Purpose |
|------|-------|---------|
| src/core/builder.ts | 328 | Core builder, _extractCaptureNames, compile, MatchResultClass |
| src/core/types.ts | 153 | Type definitions, SingleMatch, FailedMatch, MatchResult |
| src/index.ts | 18 | Entry point / exports |
| src/syntax/groups.ts | 51 | .capture() and .group() implementations |
| src/syntax/quantifiers.ts | 191 | Quantifier implementations (children wrapping) |
| src/syntax/alternation.ts | 41 | Alternation/or implementation |
| tests/syntax.test.ts | 137 | Existing raw pattern test (no runtime capture check) |
| tests/builder.test.ts | 86 | Builder architecture tests |
| tests/groups/groups.test.ts | 43 | Capture group tests |
| tests/flags_excution_engine.test.ts | 118 | Execution engine + capture tests |
| .t-think/PROJ-001/problem-alignment.md | 158 | Approved problem alignment |
| .t-think/PROJ-001/state.yaml | 188 | State definition |
| .t-think/PROJ-001/investigation-input.yaml | 129 | Investigation delegation packet |
