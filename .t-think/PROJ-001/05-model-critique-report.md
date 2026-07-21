# Model Critique Report — PROJ-001

**Status:** `DRAFT`  
**Phase:** `MODEL_CRITIQUE`  
**Date:** 2026-07-21  
**Critic:** `t-critic`  
**Target:** System Model (`03-system-model.md`, `03a-model-elements.jsonl`, `03b-model-relations.jsonl`, `03c-system-model.mmd`, `04-traceability-matrix.csv`, `04a-system-model-output.yaml`)

---

## 1. Executive Summary

This critique evaluates the TS-Rex system model for the TypeScript type-inference vs. runtime `MatchResult` consistency gap in `.raw<T>()`. **Overall assessment: the model is substantially correct.** Its core claims about the gap and root cause are factually accurate and well-supported by evidence.

However, **8 findings** were identified across the dimensions of accuracy, completeness, evidence strength, and epistemic discipline. These are primarily about evidence completeness and explanatory nuance — not about factual errors that invalidate the model.

| Classification | Count |
|---------------|-------|
| **ACCEPTED** | 4 |
| **PARTIALLY_ACCEPTED** | 2 |
| **REJECTED_WITH_EVIDENCE** | 2 |
| **REQUIRES_INVESTIGATION** | 0 |

No blocking issues were found. The model is sound for downstream solution design.

---

## 2. Evaluation Dimensions

### 2.1 Accuracy — Factual Errors

**Assessment: No material factual errors.**

All six model claims listed in the critique mission statement were verified against source code:

| Model Claim | Source Verification | Verdict |
|-------------|-------------------|---------|
| Type inference merges `NewCaptures` via `TCaptures & NewCaptures` | `builder.ts:67`: `_chain<TCaptures & NewCaptures, TFlags>({ type: 'raw', value: str })` | ✅ Correct |
| `_extractCaptureNames()` ignores `type: 'raw'` nodes | `builder.ts:134-152`: Only `if (node.type === 'capture')` handles extraction; no `type === 'raw'` branch | ✅ Correct |
| `compile()` uses `_extractCaptureNames()` output for `groupNames` | `builder.ts:171`: `const groupNames = Array.from(new Set(this._extractCaptureNames(this.chunks)))` | ✅ Correct |
| `MatchResultClass` only assigns properties in `groupNames` | `builder.ts:226-234`: Loop over `groupNames` only | ✅ Correct |
| Raw-declared captures never appear at runtime | Verified by runtime tests F-013, F-015, F-018 — all 14 test scenarios confirm absence | ✅ Correct |
| Root cause: `_extractCaptureNames()` skipping raw nodes | Causal chain verified: skip raw → groupNames empty → MatchResultClass does not assign → runtime absence | ✅ Correct |

**Minor note:** The model's F-004 evidence record quotes the `_extractCaptureNames()` comment. The full comment in `builder.ts:142-147` also contains the phrase *"it will execute and work at runtime"* and mentions *"Proxy/Getter fallback."* The model correctly focuses on the "not processed" aspect but underplays the aspirational/incomplete nature of this comment. The comment implies the author believed a runtime mechanism existed or was planned, which the model does not explicitly note. This is discussed further in Finding PARTIAL-01.

---

### 2.2 Completeness — Missing Dimensions

**Assessment: Minor gaps in evidence documentation and alternative explanations.**

#### Missing Evidence Records

1. **Proxy/Getter search not documented.** The model states *"The model does not cover proxy or getter fallback mechanisms as none were found"* (`03-system-model.md` §11, line 315), but no evidence record in the ledger documents a search for Proxy/Getter mechanisms in the codebase. An independent grep for `Proxy|getter|handler` across `src/` confirms none exist (only the comment at `builder.ts:146` and a legitimate getter at line 249), but this search was not recorded. **(ACC-02)**

2. **`_buildPattern` evidence is thin.** Model element MDL-012 cites only F-001 as evidence. F-001 documents the raw() method definition, not `_buildPattern()` directly. While `_buildPattern()` behavior at `builder.ts:103-113` is straightforward and verifiable by inspection, the evidence reference is indirect. **(ACC-03)**

3. **FailedMatch type lacks evidence reference.** Model element MDL-007 has `epistemic_status: FACT_BACKED` but `evidence_ids: []`. The type definition exists at `types.ts:104-116` but no evidence record points to it. **(ACC-04)**

#### Alternative Explanations

The model's `reasoning_disclosure` lists only one alternative: *"The gap could be an intentional design trade-off."* Several other possible explanations exist and are not evaluated:

- **Incomplete implementation:** The comment mentions Proxy/Getter fallback in present tense — this suggests a planned mechanism that was never built. The gap may be an uncompleted feature rather than a design trade-off.
- **Refactoring regression:** The pattern may have worked in an earlier version and regressed.
- **Oversight in extraction:** The author may have simply forgotten to add `type === 'raw'` handling to `_extractCaptureNames()` — the comment's final line *"Wait, we can safely just extract from the AST structure we control"* suggests this was being actively reconsidered.

These alternatives do not invalidate the model's description of the **current** gap, but exploring them would strengthen the model's explanatory power. **(PARTIAL-02)**

---

### 2.3 Evidence Strength — Are Claims Properly Supported?

**Assessment: Mostly strong evidence, with a few imprecisions.**

#### Strengths
- **Direct source code evidence** (F-001 through F-010): Every code path claim maps directly to source lines.
- **Reproducible runtime tests** (F-013, F-015, F-018): The gap is demonstrated across 14 test scenarios in 2 test files.
- **Type-level verification** (F-017): `expect-type` assertions confirm the type system behavior.
- **Falsification conditions provided:** All critical elements include explicit falsification tests.

#### Weaknesses

| Issue | Element | Problem | Severity |
|-------|---------|---------|----------|
| Intended behaviors labeled FACT_BACKED with no evidence | MDL-024, MDL-025, MDL-026 | These are normative expectations from problem alignment, not empirical facts. Label is epistemically imprecise. | Low |
| Missing evidence reference | MDL-007 (FailedMatch) | FACT_BACKED with empty evidence_ids | Low |
| Indirect evidence only | MDL-012 (_buildPattern) | Cites only F-001 (raw() method), not direct inspection | Low |

None of these weaken the model's core findings. They are documentation and classification issues. **(ACC-01)**

---

### 2.4 Alternative Explanations — Could the Gap Be Different?

**Assessment: The model's root-cause chain is sound, but alternative explanations deserve more discussion.**

The model claims the causal chain:
```
raw node type ignored → capture names not extracted → groupNames empty → MatchResultClass does not assign → runtime absence
```

**Could the gap have a different root cause?** Four alternative theories were considered:

| Alternative | Assessment | Verdict |
|------------|-----------|---------|
| **Proxy/Getter fallback exists but was not triggered in tests** | Verified by grep: No Proxy usage anywhere in `src/`. The single getter is for `indices`, unrelated to capture properties. | **Rejected** — no evidence of such mechanism |
| **Dynamic `raw.groups` enumeration in MatchResultClass** | Verified in source: MatchResultClass only iterates `groupNames`, not all keys in `raw.groups`. | **Rejected** — code shows only groupNames loop |
| **The gap is introduced at the regex compilation level, not extraction** | Native RegExp correctly captures groups (F-014). The issue is purely in the MatchResultClass assignment layer. | **Rejected** — native engine works correctly |
| **TypeScript type erasure somehow affects runtime** | Type erasure removes generics at compile time, which is normal. The gap exists because the runtime code path never extracts raw capture names, not because of type erasure. | **Rejected** — type erasure is unrelated |

The model's root cause is the only supported explanation.

---

### 2.5 Epistemic Discipline — Hidden Assumptions

**Assessment: Generally good discipline; one minor overclaim.**

The model asserts (*03-system-model.md* §12, line 322): *"No assumptions were required for this model. All material claims are FACT_BACKED (18 facts) or INFERENCE_BACKED (2 inferences)."*

This is **very close to accurate** but slightly overstated:

1. **Intended behaviors are not facts.** MDL-024/025/026 are labeled FACT_BACKED but carry normative expectations from problem alignment. They are not observations of system behavior.
2. **The "no assumptions" claim itself depends on the implicit assumption** that no undocumented runtime mechanism (like a prototype patching or Proxy from another module) could supply the missing captures. This is a reasonable assumption given the thorough code inspection, but it cannot be proven absent.

These are minor epistemic concerns. The model's discipline is otherwise strong — all factual claims cite evidence IDs, and falsification conditions are explicit.

**(ACC-01 covers the intended behavior labeling.)**

---

### 2.6 Scope — Edge Cases and Configurations

**Assessment: Scope coverage is thorough.**

The model covers the following configurations:
- ✅ Simple single capture
- ✅ Multiple captures
- ✅ Global flag
- ✅ Sticky flag
- ✅ hasIndices / complex path
- ✅ Quantifier nesting
- ✅ Group nesting
- ✅ Multiple raw() calls
- ✅ Mixed capture() + raw() patterns
- ✅ raw() without generic parameter (default `Record<string, never>`)

The edge-case test suite (14 tests across 2 files) covers all the above. No configuration was found where raw-declared captures appear at runtime.

**One gap in scope documentation:** The case of `raw()` *without* generic (defaulting to `Record<string, never>`) is tested in the verification tests (test: "raw() without generic (default) - consistent: no capture properties") but is not called out in the model narrative as a **consistent** case — i.e., where type and runtime agree on the absence. This is a minor documentation gap, not a model error.

---

### 2.7 Invariants — Are They Actually Invariant?

**Assessment: All three claimed invariants are correct.**

| Invariant | Verification | Hardness |
|-----------|-------------|----------|
| **INV-01**: AST node type determines extraction behavior | Hard-coded `if (node.type === 'capture')` at `builder.ts:135`. No other node types trigger capture name extraction. Verified by code inspection. | **HARD** — no conditional path or polymorphism |
| **INV-02**: groupNames drives MatchResult completeness | MatchResultClass at `builder.ts:226-234` iterates `groupNames` exclusively. No other property assignment mechanism for captures. | **HARD** — the loop is the only assignment mechanism |
| **INV-03**: Raw string opacity (library does not parse raw strings) | `builder.ts:142-147` comment documents this. `_extractCaptureNames` has no regex parsing for raw strings. | **SOFT** — could be changed but requires regex parsing |

All three invariants withstand adversarial scrutiny. No counterexample was found.

---

## 3. Detailed Critique Findings

### ACC-01: Imprecise epistemic classification of intended behaviors

**Target:** MDL-024, MDL-025, MDL-026 in `03a-model-elements.jsonl`  
**Classification:** ACCEPTED  
**Severity:** Low

**Description:** Three model elements representing intended behavior carry `epistemic_status: "FACT_BACKED"` with empty `evidence_ids: []`. Intended behaviors are normative expectations, not empirical facts about the system. They derive from human-approved problem alignment, not from source code observation.

The model output YAML (`04a-system-model-output.yaml:176`) notes: *"All active elements have at least one evidence reference or are intended behaviors from problem alignment."* This shows awareness of the distinction, but the JSONL elements themselves use the wrong epistemic status label.

**Recommendation:** Designate a distinct epistemic category for intended/normative elements (e.g., `ALIGNMENT_DERIVED` or `APPROVED_INTENT`), or explicitly include the problem alignment artifact as an evidence reference.

**Does not invalidate the core model.**

---

### ACC-02: Missing evidence record for Proxy/Getter search

**Target:** `03-system-model.md` §11 (line 315) — *"The model does not cover proxy or getter fallback mechanisms as none were found."*  
**Classification:** ACCEPTED  
**Severity:** Low

**Description:** The model states that no Proxy/Getter mechanisms were found, but no evidence record documents this search. The source code comment at `builder.ts:146` mentions *"or we rely on the Proxy/Getter fallback"* in present tense, making it important to confirm this does not exist.

A post-hoc grep across `src/**/*.ts` for `Proxy|getter|fallback` confirms only:
- `builder.ts:146` — the comment itself
- `builder.ts:249` — `Object.defineProperty(this, 'indices', { get() {...} })` — a legitimate property getter for indices, unrelated to capture properties

No Proxy or getter-based capture resolution mechanism exists.

**Recommendation:** Add an evidence record (e.g., F-019: "No Proxy/Getter fallback mechanisms found in codebase") documenting the search, or reference the grep results in the evidence ledger.

**Does not invalidate the core model. The claim is correct, just undocumented.**

---

### ACC-03: Weak evidence for _buildPattern behavior

**Target:** MDL-012 in `03a-model-elements.jsonl`  
**Classification:** ACCEPTED  
**Severity:** Low

**Description:** Model element MDL-012 (*_buildPattern Method*) cites only F-001 as evidence. F-001 documents the `raw()` method implementation at `builder.ts:65-69`, not `_buildPattern()` which is at `builder.ts:103-113`. While `_buildPattern()` behavior is straightforward and confirmed by code inspection, the evidence reference is indirect.

**Recommendation:** Add a dedicated evidence record (F-020) documenting `_buildPattern()` source code at `builder.ts:103-113`, or reference the existing F-008 (capture node structure) to show how `_buildPattern` handles prefix/suffix/children for capture nodes.

**Does not invalidate the core model.**

---

### ACC-04: FailedMatch type with empty evidence_ids

**Target:** MDL-007 in `03a-model-elements.jsonl`  
**Classification:** ACCEPTED  
**Severity:** Low

**Description:** MDL-007 (FailedMatch type) has `evidence_ids: []` despite being labeled `FACT_BACKED`. The type definition exists at `types.ts:104-116` but is not referenced by any evidence record.

**Recommendation:** Add an evidence record documenting the FailedMatch type definition, or reference the type file directly in the element.

**Does not invalidate the core model.**

---

### PARTIAL-01: Unexplored implications of source code comment

**Target:** F-004 evidence interpretation in `03-system-model.md`  
**Classification:** PARTIALLY_ACCEPTED  
**Severity:** Low

**Description:** The model uses evidence F-004 to establish that *"Comment explicitly acknowledges raw nodes are not processed for name extraction."* This is accurate, but the full comment (`builder.ts:142-147`) contains additional nuance:

```
// If a user uses `.raw<{foo: string}>('(?<foo>...)')`, it will execute and work at runtime
// but won't be mapped by this exact automated list. They'll have to use `match.groups.foo` manually
// if it falls back to native groups object, or we rely on the Proxy/Getter fallback.
// Wait, we can safely just extract from the AST structure we control.
```

Three observations the model does not draw from this comment:

1. **The comment uses present tense**: *"we rely on the Proxy/Getter fallback"* — this is ambiguous between "we rely on it (it exists)" and "we would rely on it (if we implemented it)." The model assumes the latter without explicitly arguing why the former interpretation is wrong.

2. **The comment's logic chain is aspirational**: The author describes a scenario where raw captures *"execute and work at runtime"* — but in the current implementation, they do NOT work at runtime (result.id is undefined). Either the comment is mistaken about the current behavior, or there was an intent to implement a fallback that was never completed.

3. **The final sentence suggests active reconsideration**: *"Wait, we can safely just extract from the AST structure we control"* — this reads as an author realizing the current approach is suboptimal and considering an alternative. This supports the theory that the gap may be an incomplete refactoring rather than a deliberate design choice.

**Accepted:** The model is correct that the comment acknowledges raw nodes are skipped.  
**Not accepted:** The model should more fully characterize the comment's ambiguity and its implications for understanding the gap's origin.

**Recommendation:** Expand the discussion in §3.3 to note that the comment (a) implies the author believed runtime capture access existed or was intended, and (b) mentions an unimplemented fallback mechanism. This is relevant context for solution design.

**Does not invalidate the core model. The model's characterization of the current behavior is correct.**

---

### PARTIAL-02: Incomplete alternative explanations

**Target:** `04a-system-model-output.yaml` §reasoning_disclosure: alternative_explanations  
**Classification:** PARTIALLY_ACCEPTED  
**Severity:** Low

**Description:** The model lists only one alternative explanation: *"The gap could be an intentional design trade-off."* Several other alternatives exist and provide useful context:

| Alternative | Plausibility | Evidence |
|-------------|-------------|----------|
| **Incomplete feature**: Proxy/Getter fallback was planned but never implemented | Moderate | Comment mentions this in present tense with "or we rely on" |
| **Refactoring regression**: Previous version had runtime support that was lost | Low | No git history of alternative implementations examined |
| **Oversight**: Author simply did not add `type: 'raw'` handling to `_extractCaptureNames()` | Moderate | Comment's final line suggests author was reconsidering approach |

**Accepted:** The model should acknowledge these alternatives, even briefly.  
**Not accepted:** These alternatives would not change the model's description of the current gap. They provide context for understanding the gap's origin.

**Recommendation:** Expand the `alternative_explanations` list in `04a-system-model-output.yaml` to include the incomplete-implementation and oversight theories alongside the design-trade-off theory.

**Does not invalidate the core model.**

---

### REJ-01: Alleged mermaid diagram redundancy

**Target:** `03c-system-model.mmd` lines 72-73  
**Classification:** REJECTED_WITH_EVIDENCE  
**Severity:** N/A

**Description:** A proposed critique suggested two relations from MDL-001 to MDL-014 (*"raw() produces"* and *"holds chunks[]"*) are redundant.

**Evidence:** These are distinct relation types in `03b-model-relations.jsonl`:
- REL-001: type `COMPOSITION`, description *"RegexBuilder.raw() method produces Raw AST Node"*
- REL-003: type `COMPOSITION`, description *"RegexBuilder holds chunks array which contains ASTNode instances"*

The first describes the production relationship (method call creates node), the second describes the structural containment (chunks array holds all nodes). The diagram correctly shows both as distinct arrows.

**Verdict:** Not an error. Relations are semantically distinct.

---

### REJ-02: Alleged inadequate coverage of fast vs. complex paths

**Target:** `03-system-model.md` §§5.4-5.5  
**Classification:** REJECTED_WITH_EVIDENCE  
**Severity:** N/A

**Description:** A proposed critique suggested the model inadequately separates the fast-path and complex-path contributions to the gap.

**Evidence:** The model's narrative clearly distinguishes:
- §5.4 Fast Path: *"No capture group properties are included"* — captures missing because path does not even attempt to populate them
- §5.5 Complex Path: *"Iterates groupNames (which excludes raw captures). For each name: this[name] = raw.groups[name]. Raw captures declared via generic are NEVER assigned."* — captures missing because MatchResultClass iterates only groupNames

Both paths are covered and correctly characterized.

**Verdict:** Not an error. The model's coverage of both paths is adequate.

---

## 4. Evidence Integrity Audit

### Cross-Reference Verification

All 13 evidence IDs referenced in the model exist in the evidence ledger. The 4 unused evidence IDs (F-009, F-012, F-016, INF-002) are appropriately excluded from model elements — they provide contextual or supporting information not needed for primary model claims.

### Falsification Condition Audit

All critical model elements include falsification conditions:

| Element | Falsification Condition | Testability |
|---------|-----------------------|-------------|
| MDL-001 (RegexBuilder) | Evidence that RegexBuilder mutates state | ✅ Testable |
| MDL-003 (_extractCaptureNames) | Evidence that it processes 'raw' nodes | ✅ Code inspection |
| MDL-005 (MatchResultClass) | Evidence that it assigns beyond groupNames | ✅ Code inspection |
| MDL-021 (Runtime omission) | Runtime test where result.id is defined | ✅ Reproducible test |
| MDL-027 (Behavior gap) | Runtime test demonstrating raw capture exists | ✅ Already tested — all fail |

No falsification condition has been violated by available evidence.

### Unused Evidence

Four evidence records are not referenced by model elements:
- **F-009** (*_extractCaptureNames recurses into children*): Relevant but subsumed by F-003
- **F-012** (Git snapshot info): Procedural metadata, not model content
- **F-016** (*_test_addCapture same pattern*): Noted in AB-10 but not used as evidence for model elements
- **INF-002** (Compatibility inference): Provides supporting context but not needed for core model

This is acceptable. Not every evidence record needs to be a model element.

---

## 5. Invariants Stress Test

### INV-01: AST Node Type Determines Extraction Behavior
- **Stress test:** What if a new node type is added? The conditional at `builder.ts:135` only checks `type === 'capture'`. Any new capture-bearing node type would be silently ignored. This is a fragility point but not an error in the model.
- **Verdict:** Correct as stated.

### INV-02: groupNames Drives MatchResult Completeness
- **Stress test:** Could properties leak in through prototype chain? `MatchResultClass.prototype` is the default Function prototype. No capture properties are assigned there. `Object.defineProperty` is only used for `indices`. Safe.
- **Verdict:** Correct as stated.

### INV-03: Raw String Opacity
- **Stress test:** Could the library parse raw strings in any other code path? Search of `src/**/*.ts` for regex parsing patterns (`.match(`, `.exec(`, `RegExp(`) showed no string parsing in `_extractCaptureNames` or `_buildPattern` beyond the capture prefix extraction at line 137.
- **Verdict:** Correct as stated.

---

## 6. Gate Recommendation

| Dimension | Assessment |
|-----------|------------|
| Core model accuracy | ✅ Correct |
| Evidence support | ✅ Sufficient but 4 minor documentation gaps |
| Completeness | ✅ Adequate with minor explanatory gaps |
| Epistemic discipline | ✅ Good, 1 minor imprecision |
| Invariant correctness | ✅ All three verified |
| Alternative explanations | ⚠️ At least 2 additional alternatives should be documented |

**Gate status:** `AWAITING_HUMAN_APPROVAL`  
**Proposed next state (upon approval):** `READY_FOR_CHANGE_OPTIONS`  
**Revision directives:** None required. The model is substantially correct and ready for downstream use.

**Recommended but non-blocking improvements:**
1. Reclassify intended behavior elements (MDL-024, MDL-025, MDL-026) to a non-FACT_BACKED epistemic status
2. Add evidence record documenting Proxy/Getter search
3. Add evidence record for _buildPattern() source code inspection
4. Add evidence record for FailedMatch type definition
5. Expand the source comment analysis in §3.3 to include aspirational/incomplete implications
6. Expand alternative explanations to include incomplete-implementation and oversight theories

---

## 7. Summary Statistics

| Metric | Value |
|--------|-------|
| Model elements evaluated | 33 |
| Model relations evaluated | 30 |
| Invariants stress-tested | 3 |
| Critiques evaluated | 8 |
| — ACCEPTED | 4 |
| — PARTIALLY_ACCEPTED | 2 |
| — REJECTED_WITH_EVIDENCE | 2 |
| — REQUIRES_INVESTIGATION | 0 |
| Evidence records cross-referenced | 20 |
| Unused evidence records | 4 |
| Blocking issues found | 0 |

---

*Generated by `t-critic` — Governed Multi-Agent SDLC Orchestrator*
