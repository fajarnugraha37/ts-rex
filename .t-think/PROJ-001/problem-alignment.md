# Problem Alignment Artifact — PROJ-001

**Status:** `APPROVED_FOR_INVESTIGATION` ✅  
**Skill:** `t-problem-alignment`  
**Date:** 2026-07-21  
**Requester:** Fajar Abdi Nugraha  

---

## Problem Statement (Normalized)

Verifikasi apakah generic type parameter `<NewCaptures>` pada method `RegexBuilder.raw<NewCaptures>(str)` secara konsisten direpresentasikan antara TypeScript type inference dan runtime `MatchResult` object yang dikembalikan oleh `.exec()`.

---

## Observed Behavior

| Aspek | Detail |
|-------|--------|
| Status | **Pure exploratory** — belum ada bukti konkret inconsistency |
| Dugaan | Mungkin ada gap antara type inference dan runtime MatchResult saat menggunakan `.raw<T>()` |
| Evidence | Belum ada |
| Determinisme | Unknown |

---

## Expected Behavior

Setiap key yang dideklarasikan di generic parameter `NewCaptures` harus:

1. **Muncul sebagai property** di objek hasil `.exec()` (tidak `undefined` saat match sukses)
2. **Tipe data `string`** (sesuai deklarasi `Record<K, string>`)

Definisi oleh: **Human (requester)**

---

## Definisi "Consistency"

**Consistency** = property *eksis* di result object **dan** tipe datanya *benar* (`string`).

Dua dimensi:

| Dimensi | Yang Diuji |
|---------|-----------|
| **Property existence** | Apakah key dari `NewCaptures` muncul di object hasil `.exec()`? |
| **Type correctness** | Apakah nilai property bertipe `string` (bukan `undefined`) saat `isMatch: true`? |

---

## Scope

### In Scope

- Method `RegexBuilder.raw<NewCaptures>(str)`
- Konsistensi antara TypeScript type inference dan runtime `MatchResult`
- Reproduksi behavior aktual dari kode (identifikasi apakah ada gap)
- Dokumentasi contract publik `.raw<T>()`
- Usulan solusi (setelah investigasi)

### Out of Scope

- Method `.rawClass()` — tidak termasuk
- Method builder lain (`.capture()`, `.group()`, `.or()`, dll)
- Build-time compilation / unplugin transform
- Performance benchmarking
- Perubahan public API signature

---

## Constraints

| # | Constraint |
|---|-----------|
| C1 | **Backward compatible** — tidak boleh break existing behavior |
| C2 | **Zero dependencies** — tetap tanpa runtime dependencies |
| C3 | **No public API changes** — signature method tidak berubah |
| C4 | **No assumption of defect** — harus di-reproduce dulu, tidak asumsikan ada bug |

---

## Known Facts

- `.raw<NewCaptures>(str)` adalah method di `RegexBuilder` (didefinisikan di `src/core/builder.ts:65-69`)
- Generic `<NewCaptures>` bertipe `Record<string, unknown>`, di-merge ke `TCaptures` via intersection: `RegexBuilder<TCaptures & NewCaptures, TFlags>`
- AST node yang dihasilkan: `{ type: 'raw', value: str }`
- Tidak ada bukti konkret inconsistency saat ini

---

## Interpretations

| ID | Original | Normalized | Confidence | Confirmed |
|----|----------|------------|------------|-----------|
| I1 | "investigate whether manually registered named captures in raw\<T\>() are represented consistently" | Investigasi untuk memverifikasi apakah generic type `<NewCaptures>` pada method `.raw<NewCaptures>(str)` secara konsisten direpresentasikan di TypeScript inference dan runtime MatchResult | High | ✅ |
| I2 | "manually registered named captures" | Generic parameter `<NewCaptures extends Record<string, unknown>>` pada method `.raw<NewCaptures>(str)` | High | ✅ |
| I3 | "TypeScript inference" | Type-level hasil builder chain: `RegexBuilder<TCaptures & NewCaptures, TFlags>` setelah memanggil `.raw<NewCaptures>()` | Medium | ✅ |
| I4 | "runtime MatchResult" | Objek konkret yang dikembalikan oleh `compiledRegex.exec(str)` | Medium | ✅ |

---

## Definisi Terminologi

| Term | Definisi |
|------|----------|
| `.raw<T>()` | Method `RegexBuilder.raw<NewCaptures>(str)` — power user escape hatch yang menginjeksi string regex mentah ke AST tanpa auto-escaping, dengan generic parameter `NewCaptures` untuk mendaftarkan capture group secara manual di level tipe. |
| Consistency | Setiap key di `NewCaptures` muncul sebagai property di objek hasil `.exec()` dengan nilai bertipe `string` (saat match sukses). Property eksis dan tipe data benar. |
| TypeScript inference | Type-level hasil builder yang tercermin di parameter generic `RegexBuilder<TCaptures, TFlags>` setelah memanggil `.raw<NewCaptures>()`. |
| Runtime MatchResult | Objek `SingleMatch<TCaptures, TFlags>` atau `FailedMatch<TCaptures, TFlags>` yang dikembalikan oleh `compiledRegex.exec(str)`. |

---

## Acceptance Signals

Test yang lulus yang memverifikasi:

1. **Property existence** — Setiap key di `NewCaptures` ada sebagai property di result `.exec()`
2. **Type correctness** — Tipe property adalah `string` (saat `isMatch: true`)

Test dapat berupa:
- Runtime assertion (`expect(result.key).toBe("value")`)
- Static type assertion (`expectTypeOf(result).toMatchTypeOf<...>()`)

---

## Deferred Investigation Questions

| ID | Question | Alasan Ditunda |
|----|----------|---------------|
| D1 | Apakah AST node tipe `raw` diproses oleh `_extractCaptureNames()` di builder.ts? | Harus di-reproduce dari kode — ini tugas INVESTIGATION |
| D2 | Bagaimana `.raw<T>()` memengaruhi tipe hasil `.exec()`? Apakah `T` benar-benar masuk ke `TCaptures`? | Harus di-test via type assertions |
| D3 | Apakah ada runtime code path yang melewatkan mapping capture dari grup raw? | Harus di-investigasi dari kode builder.ts (`compile()`) |
| D4 | Apakah ada kasus edge dengan nested quantifiers + `.raw()`? | Exploratory — perlu reproduksi |

---

## Approval Record

| Field | Value |
|-------|-------|
| Approved by | Human (Fajar Abdi Nugraha) |
| Approval timestamp | 2026-07-21 ~10:20 |
| Approval statement | "approve" |
| Gate status | `APPROVED_FOR_INVESTIGATION` |

---

## Next Valid Transitions

```
PROBLEM_ALIGNMENT ──> INVESTIGATION  ← current
PROBLEM_ALIGNMENT ──> REJECTED
PROBLEM_ALIGNMENT ──> PROBLEM_ALIGNMENT
```

---

*Generated by `t-think` — Governed Multi-Agent SDLC Orchestrator*
