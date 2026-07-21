# Solution Options — PROJ-001: Closing the Type-Runtime Gap for `.raw<T>()`

**Status:** DRAFT  
**Phase:** SOLUTION_DESIGN  
**Date:** 2026-07-21  
**Designer:** t-modeler  

---

## 1. Design Targets

### Problem
**BG-01 (MDL-027)**: TypeScript type inference includes captures from `.raw<T>()` generic parameter, but runtime `MatchResult` does NOT populate them.

### Root Cause Chain (from model)
1. `_extractCaptureNames()` skips `type: 'raw'` AST nodes (MDL-016, F-003, F-004)
2. Raw-declared capture names never enter `groupNames` (MDL-017, F-005)
3. `MatchResultClass` assigns only names present in `groupNames` (MDL-019, F-007)
4. Fast path (no captures) returns simple POJO with no capture properties (MDL-018, F-006)

### Required Targets
| Target ID | Description | Source |
|-----------|-------------|--------|
| T-01 | Raw-declared captures populated at runtime (property existence) | IB-01, Problem Alignment |
| T-02 | Values typed string (not undefined when isMatch: true) | IB-02, Problem Alignment |
| T-03 | Type-runtime structural consistency | IB-03, Problem Alignment |
| T-04 | Backward compatible (existing behavior preserved) | C1 |
| T-05 | Zero runtime dependencies | C2 |
| T-06 | No public API signature changes | C3 |

### Invariants To Change
- **INV-03 (SOFT)**: Raw string opacity -- the library does not parse raw strings. Three of four options relax this.
- **INV-01 (HARD)**: Only type === capture nodes processed by _extractCaptureNames(). Options A, C, D add type === raw handling.
- **INV-02 (HARD)**: groupNames drives MatchResult completeness. Options B and D change or supplement this.

---

## 2. Option A: Extraction-Time Raw String Regex Parsing

### Type
String parsing at extraction time.

### Enforcement Point
`_extractCaptureNames()` in `src/core/builder.ts:132-154`.

### Mechanism Description
Add a type === raw branch within _extractCaptureNames() that applies a regex to node.value to extract named capture group patterns:

```typescript
if (node.type === 'capture') {
    // existing logic: extract from prefix
} else if (node.type === 'raw' && node.value) {
    const rawCaptureRe = /\(\?<([a-zA-Z_]\w*)>/g;
    let m;
    while ((m = rawCaptureRe.exec(node.value)) !== null) {
        names.push(m[1]);
    }
}
```

The extracted names flow through the existing pipeline:
- names -- Array.from(new Set(...)) -- groupNames
- groupNames drives MatchResultClass assignment
- groupNames.length > 0 forces complex path (no fast path omission)

### State and Contract Changes
- **_extractCaptureNames()**: New behavior path for type: raw nodes. Private method -- no contract change.
- **compile()**: No change. groupNames now includes raw captures automatically.
- **MatchResultClass**: No change. Existing loop handles all names in groupNames.
- **Types**: No changes to types.ts.

### Compatibility and Migration Impact
- **C1 (backward compatible)**: Yes. Only adds previously-missing captures.
- **C2 (zero dependencies)**: Yes. Built-in regex only.
- **C3 (no public API changes)**: Yes. Only private method changes.
- **Migration**: None required. Existing code continues working; raw captures now appear at runtime.

### False Positive Risk Analysis
The regex matches (?<name>...) syntax. False positive scenarios:

| Scenario | Raw String | Match? | Risk |
|----------|-----------|--------|------|
| Normal capture | raw string with `(?<id>...)` | id captured | None |
| Multiple captures | raw string with `(?<id>...)(?<name>...)` | id, name captured | None |
| Nested in char class | `(?<id>[a-z(?<fake>)]+)` | fake is false match | Low |
| Escaped paren | escaped patterns | potential false match | Low |
| No captures | hello world | none captured | Correct |

The regex-based approach has known limitations: it cannot distinguish between a named capture group and the literal text inside a character class. In practice this is rare, but it is a **residual false-positive risk**.

### Assumptions and Unknowns
- **Assumes** raw strings contain syntactically valid regex fragments.
- **Assumes** all (?<name>...) patterns in raw strings are intentional named capture groups.
- **Unknown**: Frequency of character classes containing (?< in raw strings.
- **Unknown**: Whether multiple raw() calls on the same builder could create duplicate names (handled by new Set()).

### Verification Strategy
1. Unit test: rx().raw({id: string}) with capture pattern -- result.id is correct string
2. Unit test: rx().raw() with multiple captures -- both populated
3. Unit test: Mixed .capture() + .raw() -- all captures present
4. Unit test: Raw without captures -- result has only isMatch, match
5. Type test: TypeScript assertions verify type-runtime consistency
6. Edge case: Raw with char class containing literal (?<...>) -- verify behavior

### Trade-offs and Risks
| Aspect | Assessment |
|--------|-----------|
| Simplicity | Minimal change, single method |
| Performance | Parsing at every compile() call |
| False positives | Low probability but possible |
| Completeness | Catches all (?<name>) patterns in raw strings |
| Type safety | Runtime matches type declarations |

### Residual Risks
1. False positive if raw string contains literal (?<name>) in a character class.
2. Performance: regex exec() on raw strings per compile() call (negligible for typical usage).

---

## 3. Option B: Dynamic match.groups Full Passthrough

### Type
Native groups enumeration at MatchResult creation time.

### Enforcement Point
- compile() fast-path detection: src/core/builder.ts line 173
- MatchResultClass constructor: src/core/builder.ts lines 219-276

### Mechanism Description
Replace the groupNames-only assignment loop with enumeration of ALL native match.groups properties. No string parsing needed.

**Step 1 -- Force complex path when raw nodes exist:**
```typescript
const hasRawNodes = this.chunks.some(n => n.type === 'raw');
const isSimpleFastPath = groupNames.length === 0 && !hasIndices && !hasRawNodes;
```

**Step 2 -- In MatchResultClass, copy all native groups:**
```typescript
if (raw.groups) {
    const nativeKeys = Object.keys(raw.groups);
    for (let i = 0; i < nativeKeys.length; i++) {
        this[nativeKeys[i]] = raw.groups[nativeKeys[i]];
    }
}
```

When raw.groups is null (some engines or patterns without named groups):
```typescript
// Assign undefined for groupNames only; raw captures unknown
```

### State and Contract Changes
- **compile()**: Fast path condition changed to include !hasRawNodes.
- **MatchResultClass**: No longer reads groupNames for property assignment. Enumerates native groups instead.
- **_extractCaptureNames()**: Still used for indices and fast path detection; output for MatchResultClass no longer needed.
- **Types**: No changes.

### Compatibility and Migration Impact
- **C1**: Yes. All existing captures still work. Additional captures now appear.
- **C2**: Yes. No new dependencies.
- **C3**: Yes. No public API changes.
- **Migration**: None required.

### Key Concern: Type Safety Inversion
If user writes rx().raw('(?<id>...)') WITHOUT the generic parameter:
- Type: result type has no id property
- Runtime: result.id IS defined (captured by native engine, copied by passthrough)
- Result: Runtime has it, type doesn't -- inverse inconsistency

### Assumptions and Unknowns
- Assumes raw.groups is never null when raw !== null (not guaranteed in all engines).
- Assumes Object.keys() on raw.groups returns all capture names (correct for modern engines).
- Unknown: Whether users rely on the absence of undeclared captures for type safety.

### Verification Strategy
1. Unit test: rx().raw({id:string}) with capture -- result.id === matched value
2. Unit test: rx().raw() without generic -- result.id exists but type unaware
3. Unit test: Mixed .capture() + .raw() -- all captures populated
4. Unit test: Failed match -- no spurious properties
5. Unit test: No raw nodes -- existing behavior preserved
6. Edge case: Native raw.groups is null -- no crash

### Trade-offs and Risks
| Aspect | Assessment |
|--------|-----------|
| Simplicity | Simple change, no regex parsing |
| False positives | None -- uses native engine results |
| Inverse type gap | Runtime captures may exist without type declarations |
| Failed match | Raw captures won't be undefined on failure |
| Completeness | Always complete -- all native captures surfaced |
| Performance | Simple enumeration, no parsing |

### Residual Risks
1. Inverse type-safety gap: user doesn't declare captures in generic but runtime has them.
2. FailedMatch: raw-declared captures not assigned undefined on match failure.
3. raw.groups being null despite successful match edge case.

---

## 4. Option C: Insertion-Time Capture Name Annotation (Builder Side-Channel)

### Type
String parsing at insertion time, stored on builder instance.

### Enforcement Point
- raw() method: src/core/builder.ts lines 65-69
- Constructor and _chain(): propagation of annotation state
- compile(): merge step

### Mechanism Description
1. Add a private field _rawCaptureNames: string[] to RegexBuilder.
2. In raw(): parse the raw string to extract named capture groups, accumulate names.
3. In _chain(): propagate the accumulated raw capture names to the new builder instance.
4. In compile(): merge _rawCaptureNames with _extractCaptureNames() output to form groupNames.

**Constructor change:**
```typescript
constructor(
    public readonly chunks: ASTNode[] = [],
    public readonly _flags: Record<string, boolean> = {},
    public readonly _rawCaptureNames: string[] = []  // NEW, optional
) {}
```

**_chain() modification:**
```typescript
_chain<NewCaptures, NewFlags>(
    chunk: ASTNode,
    extraRawCaptures: string[] = []  // NEW
): RegexBuilder<NewCaptures, NewFlags> {
    return new RegexBuilder<NewCaptures, NewFlags>(
        [...this.chunks, chunk],
        this._flags,
        [...this._rawCaptureNames, ...extraRawCaptures]
    ) as any;
}
```

**raw() modification:**
```typescript
raw<NewCaptures>(str: string): RegexBuilder<TCaptures & NewCaptures, TFlags> {
    const newCaptures = this._extractRawCaptureNames(str); // NEW helper
    return this._chain<TCaptures & NewCaptures, TFlags>(
        { type: 'raw', value: str },
        newCaptures
    );
}
```

**compile() modification:**
```typescript
const extractedNames = this._extractCaptureNames(this.chunks);
const allNames = [...extractedNames, ...this._rawCaptureNames];
const groupNames = Array.from(new Set(allNames));
```

### State and Contract Changes
- **RegexBuilder**: New constructor parameter (third, optional, backward compatible).
- **_chain()**: New optional parameter. Internal method -- no public contract change.
- **raw()**: Calls name extraction and passes to _chain(). No signature change.
- **compile()**: Merges _rawCaptureNames with AST-extracted names.
- **Types**: No changes to types.ts.

### Compatibility and Migration Impact
- **C1**: Yes. Optional third constructor parameter is backward compatible.
- **C2**: Yes. No new dependencies.
- **C3**: Yes. _chain() is internal. Constructor parameter is optional. No public signature changes.
- **Migration**: None required.

### False Positive Risk
Identical to Option A -- same regex-based extraction, just at a different time.

### Duplicate Handling
- Multiple raw() calls with same capture name -- new Set() deduplicates.
- Handled correctly.

### Assumptions and Unknowns
- Same as Option A.
- Assumes _chain() is called for every builder method that needs raw capture propagation (currently true).

### Verification Strategy
Same as Option A, plus:
- Unit test: Sequential raw() calls -- all captures accumulated
- Unit test: raw() after compile() on separate builder -- no cross-contamination

### Trade-offs and Risks
| Aspect | Assessment |
|--------|-----------|
| Simplicity | Moderate complexity -- constructor change, _chain() change, merge step |
| Performance | Parse once per raw() call, not per compile() |
| False positives | Same as Option A |
| Propagation | Risk of forgetting to thread _rawCaptureNames through all chain operations |
| Type safety | Runtime matches type declarations |
| Completeness | Same as Option A |

### Residual Risks
1. Same false positive risk as Option A.
2. Threading risk: if a future builder method creates a new RegexBuilder without _chain(), raw capture names would be lost.
3. Constructor signature change (third optional parameter) changes class interface.

---

## 5. Option D: Proxy-Based Lazy Capture Resolution

### Type
Runtime lazy resolution via JavaScript Proxy.

### Enforcement Point
MatchResultClass constructor -- replaced with Proxy-based match result.

### Mechanism Description
Replace the eager property assignment in MatchResultClass with a Proxy that intercepts property reads and resolves them from the native match.groups object on demand.

**Step 1 -- Create a factory function returning a Proxy:**
```typescript
function createMatchResult(raw, knownNames, hasIndices) {
    if (raw === null) {
        return createFailedMatch(knownNames);
    }

    const base = { isMatch: true, match: raw[0] };

    return new Proxy(base, {
        get(target, prop, receiver) {
            if (prop in target) {
                return Reflect.get(target, prop, receiver);
            }
            if (typeof prop === 'string' && raw.groups && prop in raw.groups) {
                return raw.groups[prop];
            }
            return undefined;
        },
        ownKeys(target) {
            const keys = new Set([...Reflect.ownKeys(target)]);
            if (raw?.groups) {
                for (const key of Object.keys(raw.groups)) {
                    keys.add(key);
                }
            }
            return Array.from(keys);
        },
        getOwnPropertyDescriptor(target, prop) {
            if (prop in target || (raw?.groups && prop in raw.groups)) {
                return { enumerable: true, configurable: true, value: undefined };
            }
        }
    });
}
```

### State and Contract Changes
- MatchResultClass: Removed or simplified. Replaced with Proxy factory function.
- compile(): Fast path detection changed (same as Option B).
- Types: No changes to types.ts.
- Proxy: Must be available (ES2015+).

### Compatibility and Migration Impact
- **C1**: Behavior changes for Object.keys() and spread -- now includes native capture keys. This IS the desired change.
- **C2**: Yes. Proxy is built-in (ES2015+).
- **C3**: Yes. All public API signatures unchanged.
- **Migration**: None required, but behavior of Object.keys() on MatchResult changes.

### Known Proxy Pitfalls
1. **JSON.stringify**: Uses ownKeys + getOwnPropertyDescriptor. Requires testing.
2. **Performance**: Proxy has per-access overhead. Current code explicitly chose eager assignment over lazy getters for performance (line 224-225).
3. **instanceof**: Proxy not transparent. result instanceof MatchResultClass would fail.
4. **Object.keys() / spread**: Works with correct traps.

### Failed Match Handling
For failed matches, we still need undefined for known capture names:
```typescript
function createFailedMatch(knownNames) {
    const base = { isMatch: false, match: null };
    for (const name of knownNames) {
        base[name] = undefined;
    }
    // Raw-declared captures not in knownNames can't be set to undefined
    // We don't know their names at runtime
}
```

This is a known limitation: for failed matches, we can't populate raw-declared captures as undefined.

### Assumptions and Unknowns
- Assumes ES2015+ target (Proxy available). If library targets ES5, this option is not viable.
- Assumes performance impact is acceptable. Proxy adds overhead on every property access.
- Unknown: Whether any users rely on result instanceof MatchResultClass.
- Unknown: Whether Proxy overhead on the hot path is acceptable.

### Verification Strategy
1. Unit test: Property access on raw captures -- correct values
2. Unit test: Object.keys(result) includes raw capture keys
3. Unit test: 'id' in result -- true for raw captures
4. Unit test: JSON.stringify(result) includes raw captures
5. Unit test: Spread includes raw captures
6. Unit test: Failed match -- raw captures not present
7. Performance test: Benchmark Proxy vs. eager assignment

### Trade-offs and Risks
| Aspect | Assessment |
|--------|-----------|
| Simplicity | Complex -- Proxy with multiple traps, edge cases |
| Performance | Per-access overhead (get trap on every read) |
| False positives | None -- uses native engine results |
| Inverse type gap | Same as Option B for success; worse for failure |
| Failed match | Cannot assign undefined for raw-declared captures |
| Completeness | All native captures surfaced (successful matches) |
| instanceof breakage | Breaks instanceof checks |

### Residual Risks
1. Proxy performance overhead on hot path.
2. Failed match cannot assign undefined for raw-declared captures.
3. instanceof breakage if any code uses instanceof MatchResultClass.
4. Proxy not fully transparent for all operations.
5. ES2015+ requirement.

---

## 6. Option Coverage Matrix

| Target | Option A | Option B | Option C | Option D |
|--------|----------|----------|----------|----------|
| T-01: Property existence | All raw captures populated | All native captures populated | All raw captures populated | All native captures populated |
| T-02: String values | Via match.groups | Via match.groups | Via match.groups | Via match.groups proxy |
| T-03: Type-runtime consistency | Matches generic declaration | Inverse gap if no generic | Matches generic declaration | Same as B |
| T-04: Backward compatible | Yes | Yes | Yes | Object.keys/spread changes |
| T-05: Zero dependencies | Yes | Yes | Yes | Yes |
| T-06: No API signature changes | Yes | Yes | Constructor param added | Yes |

---

## 7. Comparison

| Dimension | Option A | Option B | Option C | Option D |
|-----------|----------|----------|----------|----------|
| Mechanism | Parse raw string at compile time | Copy all native groups at match time | Parse raw string at insertion time | Proxy lazy resolution |
| Enforcement boundary | _extractCaptureNames() | MatchResultClass + compile() | raw() + compile() | MatchResult creation (Proxy) |
| Source of truth | RegExp exec on raw string | Native match.groups | RegExp exec on raw string (cached) | Native match.groups (lazy) |
| Complexity | Low | Low-Medium | Medium | High |
| False positives | Possible (regex parsing) | None | Same as A | None |
| False negatives | None | None | None | None |
| Performance | Parse per compile() | Fast enumeration | Parse once per raw() | Per-access Proxy overhead |
| Failed match | undefined for all declared captures | Raw captures absent (not undefined) | undefined for all declared captures | Same as B |
| Type safety (success) | Correct | Inverse gap possible | Correct | Same as B |
| ES target | ES3+ | ES5+ | ES3+ | ES2015+ |
| instanceof | Works | Works | Works | Breaks |
| Object.keys/spread | Includes all declared captures | Includes all native captures | Includes all declared captures | Requires correct traps |
| Immutability | Yes | Yes | Needs careful threading | Yes |

---

## 8. Non-Binding Recommendation

**Option A (extraction-time string parsing)** is recommended as the primary candidate for the following reasons:

1. **Minimal change footprint**: Only one private method (_extractCaptureNames()) needs modification.
2. **Architectural consistency**: Follows the existing data flow (groupNames to MatchResultClass assignment). No new mechanisms needed.
3. **Type safety preserved**: Only captures declared in the generic parameter appear at runtime. No inverse gap.
4. **Failed match correctness**: All declared captures correctly get undefined on failure via existing logic.
5. **No structural changes**: No changes to types.ts, ASTNode, or constructor signatures.
6. **Backward compatible**: Existing behavior for all non-raw captures is unchanged.

The primary risk (regex false positives) is acceptable because:
- The regex pattern correctly matches JavaScript named capture syntax
- False positives require literal (?<name>) inside character classes or escaped sequences -- exceedingly rare
- If it occurs, the result is a harmless extra property
- The existing comment (line 147) already expresses intent to extract from raw strings

**Option B** is a strong alternative if false-positive avoidance is prioritized over failed-match type safety and the inverse type gap is acceptable.

**Option C** adds complexity (constructor change, _chain threading) for a performance benefit (parse once vs. per compile) that is likely negligible since compile() is typically called once.

**Option D** introduces significant architectural change (Proxy) and performance overhead that conflicts with the library's explicit design principle of eager assignment over lazy resolution.

---

## 9. Residual Uncertainties Carried Forward

| ID | Uncertainty | Affects | Resolution Path |
|----|-------------|---------|-----------------|
| RU-01 | How frequently do raw strings contain false-positive patterns | Options A, C | Codebase audit of raw() usage |
| RU-02 | Whether any internal code uses instanceof MatchResultClass | Option D | Codebase grep |
| RU-03 | Whether ES5 target compatibility is required | Option D | Library tsconfig inspection |
| RU-04 | Whether inverse type gap (runtime capture without type declaration) is acceptable | Options B, D | Human decision |
| RU-05 | Whether constructor parameter addition violates C3 | Option C | Human interpretation |

---

## 10. References

| Reference | Artifact |
|-----------|----------|
| BG-01, MDL-027 | 03-system-model.md Section 9 -- Behavior gap |
| F-001, F-002 | evidence-ledger.jsonl -- raw() type and implementation |
| F-003, F-004 | evidence-ledger.jsonl -- _extractCaptureNames skips raw |
| F-005 | evidence-ledger.jsonl -- compile() groupNames computation |
| F-006 | evidence-ledger.jsonl -- Fast path |
| F-007 | evidence-ledger.jsonl -- MatchResultClass assignment |
| F-013, F-015, F-018 | evidence-ledger.jsonl -- Runtime gap confirmation |
| INV-01, INV-02, INV-03 | 03-system-model.md Section 10 -- Invariants |
| IB-01, IB-02, IB-03 | 03-system-model.md Section 8 -- Intended behavior |
| C1, C2, C3 | problem-alignment.md -- Constraints |

---

*Generated by t-modeler -- Governed Multi-Agent SDLC Orchestrator*
