# AUDIT: TS-Rex (`@fajarnugraha37/ts-rex`)

**Audit Date:** 2026-07-21
**Version:** 2.0.0
**License:** MIT
**Repository:** `fajarnugraha37/ts-rex`
**Published To:** npm (`@fajarnugraha37/ts-rex`), JSR (`@fajar/ts-rex`)

---

## 1. Identitas Proyek

| Atribut | Nilai |
|---------|-------|
| Nama | TS-Rex (Type-Safe Regex) |
| Package | `@fajarnugraha37/ts-rex` |
| Versi | 2.0.0 |
| Lisensi | MIT |
| Runtime | Bun 1.0+ |
| Bahasa | TypeScript 5+ |
| Bundler | tsup (CJS, ESM, IIFE/UMD) |
| Testing | Bun test + `expect-type` |
| Ketergantungan | **Zero dependencies** (hanya devDeps) |
| Cakupan Test | ~100% functions, 99.87% lines |

---

## 2. Ringkasan

TS-Rex adalah library **fluent regex builder** untuk TypeScript yang memungkinkan pengguna menyusun regular expression melalui method chaining yang aman dan *type-safe*. Capture group bernama secara otomatis diinfer oleh TypeScript, menghilangkan kebutuhan `as string` manual atau akses `match.groups` yang tidak aman.

Library ini terinspirasi oleh pendekatan Drizzle ORM: **AST generation**, **immutability**, **phantom type state** (zero runtime overhead), dan **runtime compilation**.

### Contoh penggunaan

```typescript
import { rx } from "@fajarnugraha37/ts-rex";

const pattern = rx()
  .capture("firstName", rx().oneOrMore(rx().wordChar()))
  .whitespace()
  .capture("lastName", rx().oneOrMore(rx().wordChar()))
  .compile();

const result = pattern.exec("John Doe");
if (result.isMatch) {
  console.log(result.firstName); // "John" — typed sebagai `string`
  console.log(result.lastName);  // "Doe" — typed sebagai `string`
}
```

---

## 3. Arsitektur

### 3.1 Empat Pilar Utama

1. **AST Generation** — Setiap method chaining menambahkan node `ASTNode` ke array `chunks[]`. Pattern string hanya dirakit saat `.compile()` dipanggil. Tidak ada manipulasi string mentah yang rentan error.

2. **Immutability** — Setiap method mengembalikan instance `RegexBuilder` **baru** (via `_chain()`). Builder asli tidak termutasi. Memungkinkan branching pattern dengan aman.

3. **Phantom Type State** — Type metadata disimpan dalam `declare readonly _: { captures: TCaptures; flags: TFlags }` — **zero runtime memory overhead**, murni untuk keperluan inferensi tipe.

4. **Runtime Compilation** — `.compile()` merakit AST jadi string pattern, membuat `RegExp` native, dan mengembalikan `CompiledRegex` dengan eksekusi *stateless*.

### 3.2 Skema Type System

```
RegexBuilder<TCaptures, TFlags>
  extends AlternationMethods<TCaptures, TFlags>
  extends BoundaryMethods<TCaptures, TFlags>
  extends CharacterClassMethods<TCaptures, TFlags>
  extends FlagMethods<TCaptures, TFlags>
  extends GroupMethods<TCaptures, TFlags>
  extends LookaroundMethods<TCaptures, TFlags>
  extends QuantifierMethods<TCaptures, TFlags>
```

Semua interface method didefinisikan di file `src/syntax/*.ts` masing-masing, dan diimplementasikan via `RegexBuilder.prototype` (declaration merging).

### 3.3 Execution Engine (`compile()`)

Ada **2 jalur eksekusi**:

| Jalur | Syarat | Mekanisme |
|-------|--------|-----------|
| **Fast Path** | Tidak ada capture group + tanpa flag `d` | Return POJO sederhana `{ isMatch, match }` |
| **Complex Path** | Ada capture group dan/atau flag `d` | `MatchResultClass` constructor — eager assignment, bukan `Object.defineProperty` lazy getters |

Fitur keamanan:
- **Global iteration**: Setiap iterator menggunakan instance `RegExp` terisolasi
- **Sticky execution**: `lastIndex` di-reset sebelum & sesudah eksekusi
- **Zero-length match guard**: Mencegah infinite loop pada pattern seperti `.*?` atau `\b`
- **Indices caching**: `indices` di-cache setelah akses pertama

---

## 4. Struktur File

### 4.1 Source (`src/`)

| File | LOC | Tanggung Jawab |
|------|-----|----------------|
| `index.ts` | 18 | Entry point, import semua syntax extensions, re-export |
| `core/types.ts` | 153 | Interface `RegexBuilder`, `ASTNode`, `CompiledRegex`, `SingleMatch`, `FailedMatch`, `MatchResult`, simbol `entityKind` |
| `core/builder.ts` | 328 | Class `RegexBuilder`, `_chain()`, `_buildPattern()`, `_getFlagsString()`, `compile()` (fast/slow path), `rx()` factory |
| `utils/escape.ts` | 9 | `escapeLiteral()`, `escapeClass()` |
| `syntax/character-classes.ts` | 276 | `.literal()`, `.digit()`, `.wordChar()`, `.anyOf()`, `.noneOf()`, `.range()`, control chars, hex, unicode, properties |
| `syntax/boundaries.ts` | 51 | `.startOfInput()`, `.endOfInput()`, `.wordBoundary()`, `.nonWordBoundary()` |
| `syntax/groups.ts` | 51 | `.group()`, `.capture()` (validasi nama identifier) |
| `syntax/quantifiers.ts` | 191 | `.zeroOrMore()`, `.oneOrMore()`, `.optional()`, `.times()`, `.atLeast()`, `.between()`, `.lazy()` |
| `syntax/alternation.ts` | 41 | `.or()` |
| `syntax/lookarounds.ts` | 84 | `.lookahead()`, `.negativeLookahead()`, `.lookbehind()`, `.negativeLookbehind()`, `.matchPrevious()` |
| `syntax/flags.ts` | 106 | `.global()`, `.ignoreCase()`, `.multiline()`, `.dotAll()`, `.unicode()`, `.unicodeSets()`, `.sticky()`, `.withIndices()` |

**Total: ~1.350 LOC** (seluruh source, termasuk tipe)

### 4.2 Test (`tests/`)

| File | Pengujian |
|------|-----------|
| `builder.test.ts` | Immutability, phantom types, branding, generic state accumulation, compilation contract |
| `syntax.test.ts` | Literal escaping, character classes, boundaries, control chars, hex/unicode, escape hatches |
| `character-classes/classes.test.ts` | Runtime validasi `.digit()`, `.wordChar()`, `.range()`, `.anyOf()`, `.hex()`, `.unicodeProperty()`, dll |
| `groups/groups.test.ts` | Non-capturing group, named capture, backreference `matchPrevious()` |
| `quantifiers/quantifiers.test.ts` | Deep optionality types, lazy modifier, conditional `Partial` |
| `grouping_quantifiers_alternation.test.ts` | Groups + quantifiers + alternation + lookarounds (pattern + type assertions) |
| `logic/syntax.test.ts` | Alternation union types, lookahead/behind runtime behavior |
| `flags_excution_engine.test.ts` | Flag compilation string, stateless execution, global iteration, sticky, indices |
| `execution-context/flags.test.ts` | Setiap flag individually + kombinasi flags |
| `execution-context/safety_and_race_conditions.test.ts` | `toRegExp()` isolation, 50 async sticky concurrent, 20 async global concurrent, partial iterator, edge cases |
| `assertions/boundaries.test.ts` | `^`, `$`, `\b`, `\B` runtime |
| `benchmark/01-05*.bench.ts` | Benchmark Simple/Medium/Complex/Extreme vs native `RegExp` |
| `integrations/` | ESM, CommonJS, Browser (UMD) smoke tests |

### 4.3 Konfigurasi

| File | Peran |
|------|-------|
| `package.json` | Metadata, scripts (`build`, `test`, `lint`, `release`), dependencies |
| `tsconfig.json` | Target ESNext, `Preserve` module, `bundler` resolution, path alias |
| `tsup.config.ts` | Build CJS/ESM/IIFE, minify, splitting, treeshake |
| `eslint.config.mjs` | ESLint flat config + typescript-eslint + prettier |
| `bunfig.toml` | Bun config: test coverage 50% threshold, `smol` mode, coverage reporter |
| `jsr.json` | JSR registry config |
| `.github/workflows/ci.yml` | CI pipeline: lint → typecheck → test (coverage) → build |
| `.github/workflows/gp-deploy.yml` | Deploy Docusaurus docs ke GitHub Pages |
| `.changeset/config.json` | Changesets untuk versioning |

---

## 5. Fitur Type System

### 5.1 Deep Optionality

Quantifier menentukan apakah capture group menjadi opsional (`string | undefined`) atau wajib (`string`) di level tipe:

| Method | Inner Captures |
|--------|---------------|
| `.optional(builder)` | `Partial<InnerCaptures>` |
| `.zeroOrMore(builder)` | `Partial<InnerCaptures>` |
| `.atLeast(0, builder)` | `Partial<InnerCaptures>` |
| `.between(0, n, builder)` | `Partial<InnerCaptures>` |
| `.oneOrMore(builder)` | `InnerCaptures` (wajib) |

### 5.2 Alternation Union

`.or()` menghasilkan intersection `Partial<TCaptures> & Partial<OtherCaptures>`, merepresentasikan mutual exclusivity. Kedua branch bisa `undefined`.

### 5.3 Flags → Return Type

Flag memodifikasi return type `.exec()`:

| Flag | Return Type |
|------|-------------|
| `global` | `IterableIterator<SingleMatch>` |
| Tanpa `global` | `SingleMatch \| FailedMatch` |
| `hasIndices` | Menambahkan `indices` property di `SingleMatch`/`FailedMatch` |

### 5.4 Nominal Typing

`Symbol.for('regex:entityKind')` digunakan untuk branding, mencegah passing objek non-builder ke method yang memerlukan `RegexBuilder`.

---

## 6. Test Coverage

### 6.1 Coverage Report (dari README)

| Module | Funcs | Lines |
|--------|-------|-------|
| `src/core/builder.ts` | 100% | 100% |
| `src/index.ts` | 100% | 100% |
| `src/syntax/alternation.ts` | 100% | 100% |
| `src/syntax/boundaries.ts` | 100% | 100% |
| `src/syntax/character-classes.ts` | 100% | 100% |
| `src/syntax/flags.ts` | 100% | 100% |
| `src/syntax/groups.ts` | 100% | 100% |
| `src/syntax/lookarounds.ts` | 100% | 100% |
| `src/syntax/quantifiers.ts` | 100% | 97.33% |
| `src/utils/escape.ts` | 100% | 100% |
| **All files** | **100%** | **99.87%** |

Satu-satunya uncovered line: `quantifiers.ts:134` (baris `throw` pada validasi `lazy()`).

### 6.2 Yang Sudah Diuji

- Immutability (shallow & deep copy chunks)
- Phantom type properties tidak ada di runtime (`undefined`)
- Type branding dengan symbol
- Generic state accumulation (captures + flags)
- Semua character classes dan control characters
- Auto-escaping special characters
- Range validation (single character only)
- Hex/unicode format validation
- Invalid capture group names
- Nested capturing groups
- Deep optionality tipe
- Alternation mutual exclusivity runtime + tipe
- Lookarounds (positive/negative, lookahead/behind)
- Backreference dengan validasi tipe
- Flag compilation string
- Stateless global/sticky execution (dijalankan 50× concurrent)
- Race condition pada generator global (20× concurrent)
- Partial consumption iterator isolation
- `toRegExp()` factory isolation (tidak saling memengaruhi)
- Indices caching (`d` flag)

### 6.3 Yang Belum Diuji (Potensi Celah)

- Capture group collision (duplicate name — akan throw `SyntaxError` di runtime karena RegExp native, tapi tidak terdeteksi di level tipe)
- Fallback behavior jika environment tidak mendukung `v` flag (`unicodeSets`)
- Penggunaan `.raw()` dengan nama capture group yang bentrok dengan builder
- `v` flag (unicodeSets) di runtime engine lama

---

## 7. Performa

### 7.1 Benchmark Bun v1.3.13

| Complexity | Library | Native | Overhead |
|------------|---------|--------|----------|
| Simple | ~45 ns / 0 bytes | ~46 ns / 0 bytes | ~ -1 ns (lebih cepat) |
| Medium (Email) | ~650 ns / 0 bytes | ~224 ns / 0 bytes | ~426 ns |
| Complex (URL) | ~511 ns / 9 bytes | ~295 ns / 0 bytes | ~216 ns |
| Extreme (Log) | ~7.58 µs / 181 bytes | ~0.24 µs / 1.6 bytes | ~7.34 µs |

### 7.2 Benchmark Node.js v24.14.0

| Complexity | Library | Native | Overhead |
|------------|---------|--------|----------|
| Simple | ~104 ns / 129 bytes | ~99 ns / 128 bytes | ~5 ns |
| Medium (Email) | ~355 ns / 488 bytes | ~220 ns / 384 bytes | ~135 ns |
| Complex (URL) | ~59 ns / 80 bytes | ~297 ns / 528 bytes | **~ -238 ns** (V8 optimization artifact) |
| Extreme (Log) | ~391 ns / 504 bytes | ~246 ns / 400 bytes | ~145 ns |

**Catatan:** Pada Node.js, V8 mengoptimasi monomorphic class allocation sehingga Complex scenario kadang lebih cepat dari native. Ini bukan klaim universal — hanya artifact JIT.

---

## 8. Celah & Potensi Improvement

Berdasarkan analisis kode, pengujian, dan catatan di `.vscode/NEXT.md`:

### 8.1 Capture Group Collision (HIGH PRIORITY)

Saat ini, jika pengguna menulis:
```typescript
rx().capture("id", rx().digit()).capture("id", rx().wordChar());
```
- **Runtime**: Akan throw `SyntaxError: Duplicate capture group name`
- **Type**: Tidak ada peringatan — `TCaptures` hanya melakukan intersection

**Rekomendasi:** Implementasi state transition logic agar `.capture()` menolak nama duplikat di level tipe (return `never` atau custom error message).

### 8.2 `as any` di Prototype Extensions (MEDIUM)

Hampir semua implementasi di `src/syntax/*.ts` menggunakan `as any` untuk meng-cast return value:

```typescript
RegexBuilder.prototype.literal = function (str: string) {
  return (this as any)._chain({ type: 'literal', value: escapeLiteral(str) });
};
```

Ini bypass type safety. Jika ada perubahan pada struktur internal, TypeScript tidak akan komplain.

**Rekomendasi:** Gunakan generic yang eksplisit saat memanggil `_chain()` dan `new RegexBuilder()`, atau gunakan type assertion yang lebih aman.

### 8.3 Internal Method Naming (LOW)

`GEMINI.md` menetapkan nama internal method adalah `chainPattern`, tetapi implementasi menggunakan `_chain`. Tidak ada dampak fungsional, hanya masalah konsistensi.

### 8.4 Build-Time Compilation (MEDIUM)

Tidak seperti `magic-regexp` (UnJS) yang menyediakan Vite plugin untuk transformasi build-time menjadi literal regex, TS-Rex sepenuhnya runtime. Setiap `.compile()` membangun AST dan membuat RegExp baru.

**Rekomendasi:** Buat `unplugin` (sudah ada skeleton di `packages/unplugin/`) untuk transform build-time.

### 8.5 Compile-Time Identifier Validation (MEDIUM)

Validasi nama capture group dilakukan **runtime** via regex `/^[a-zA-Z_][a-zA-Z0-9_]*$/`.

**Rekomendasi:** Gunakan Template Literal Types untuk validasi di level kompilasi:
```typescript
capture<Name extends ValidIdentifier<Name>>(name: Name, ...)
```

### 8.6 Environment Feature Probing (LOW)

Jika pengguna menggunakan `.unicodeSets()` (`v` flag) di runtime yang tidak mendukungnya, RegExp akan throw `SyntaxError` dengan pesan samar.

**Rekomendasi:** Deteksi environment saat inisialisasi dan lempar custom error yang deskriptif.

### 8.7 Semantic Presets (LOW)

Tidak ada preset siap pakai untuk pola umum (Email, URL, IP Address, dll). Pengguna harus membangun dari nol setiap saat.

**Rekomendasi:** Tambahkan modul `presets/` dengan builder yang sudah dikonfigurasi.

### 8.8 AST Visualization / Debugging (LOW)

Tidak ada method `.toAST()` atau `.toVisual()` untuk debugging regex kompleks.

**Rekomendasi:** Tambahkan method yang mengembalikan representasi JSON atau visual tree dari AST.

---

## 9. Dependensi & Build Chain

### 9.1 DevDependencies

| Package | Versi | Fungsi |
|---------|-------|--------|
| `@changesets/cli` | ^2.31.0 | Versioning & changelog |
| `@eslint/js` | ^10.0.1 | ESLint core |
| `@types/bun` | latest | Type definitions untuk Bun |
| `eslint` | ^10.3.0 | Linter |
| `eslint-config-prettier` | ^10.1.8 | Matikan ESLint rules yang bentrok dengan Prettier |
| `expect-type` | ^1.3.0 | Static type assertions di test |
| `mitata` | ^1.0.34 | Benchmark runner |
| `tsup` | ^8.5.1 | Bundler CJS/ESM/IIFE |
| `tsx` | ^4.21.0 | TypeScript executor |

### 9.2 Build Pipeline

1. `bun run lint` — ESLint type-checked
2. `bunx tsc --noEmit` — TypeScript compiler check
3. `rm -rf dist` — Clean output
4. `bunx tsc` — Emit declarations (`emitDeclarationOnly`)
5. `bunx tsup` — Bundle: CJS → `.cjs`, ESM → `.mjs`, IIFE → `.umd.js`

---

## 10. Keamanan & Eksekusi

### 10.1 Stateless Execution

- **Single match**: Menggunakan internal cached `RegExp`, tidak ada `lastIndex` state yang bocor
- **Global match**: Setiap iterator mendapat instance `RegExp` terisolasi
- **Sticky match**: `lastIndex` di-reset sebelum dan sesudah eksekusi
- **Zero-length guard**: Mencegah infinite loop pada `.*?` dan `\b`

### 10.2 Auto-Escaping

- `.literal(str)` — escape `.*+?^${}()|[\]\\`
- `.anyOf(chars)` / `.noneOf(chars)` — escape `] \ ^ -`
- `.range()` — validasi single character
- `.raw(str)` / `.rawClass(str)` — escape hatch tanpa proteksi (power user)

### 10.3 No Dependency

Library menggunakan **zero runtime dependencies**. Hanya mengandalkan native `RegExp` dan pure TypeScript.

---

## 11. Kesimpulan

TS-Rex adalah library yang **matang** dengan:

- ✅ **Type safety mendalam** — deep optionality, alternation union, discriminated MatchResult
- ✅ **100% function coverage** — hampir semua baris kode teruji
- ✅ **Zero runtime dependencies**
- ✅ **Stateless execution** — aman untuk concurrent usage
- ✅ **Auto-escaping** — mencegah malformed pattern
- ✅ **Dokumentasi lengkap** — Docusaurus site + API references
- ✅ **Benchmark** — 4 level complexity, 2 runtime (Bun + Node.js)

Namun, ada beberapa area yang bisa ditingkatkan:

1. **Capture group collision detection** di level tipe (sekarang hanya runtime `SyntaxError`)
2. **Eliminasi `as any`** di prototype extensions untuk maintainability
3. **Build-time compilation** via unplugin untuk zero overhead di production
4. **Compile-time identifier validation** via template literal types
5. **Semantic presets** untuk pola umum (Email, URL, IP)
