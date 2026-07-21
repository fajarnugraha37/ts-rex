import { rx, RegexBuilder } from '../../src/index';
import type { DefaultFlags } from '../../src/core/types';

// Test: Does raw<T>() produce correct type inference?
const b = rx().raw<{ id: string }>('(?<id>\\d+)');
// Expected type: RegexBuilder<Record<never, never> & { id: string }, DefaultFlags>
// Simplified: RegexBuilder<{ id: string }, DefaultFlags>

const compiled = b.compile();
// compiled.exec should return something with { id: string }
type ResultType = ReturnType<typeof compiled.exec>;
// For non-global: SingleMatch<{id: string}, DefaultFlags> | FailedMatch<{id: string}, DefaultFlags>
// SingleMatch expands to { id: string; isMatch: true; match: string }
// FailedMatch expands to { id: undefined; isMatch: false; match: null }

// So TypeScript thinks result.id is string | undefined (depending on isMatch)
// But at runtime it's always undefined

// Let's verify via a type assertion
import { expectTypeOf } from 'expect-type';

// Verify that at type level, the captures ARE present
expectTypeOf(b).toMatchTypeOf<RegexBuilder<{ id: string }, DefaultFlags>>();

// This confirms: TypeScript believes captures exist, but runtime doesn't have them
console.log('TypeScript type-check: raw<T>() correctly adds captures to type level');
