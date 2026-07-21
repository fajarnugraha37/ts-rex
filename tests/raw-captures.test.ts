import { expect, test, describe } from 'bun:test';
import { expectTypeOf } from 'expect-type';
import { rx, RegexBuilder } from '../src/index';

describe('Raw captures (`.raw<T>()`)', () => {
  // CHK-003: Primary path — raw with generic type parameter
  test('primary path: raw<{id:string}> captures at runtime', () => {
    const re = rx().raw<{ id: string }>('(?<id>\\d+)').compile();
    const result = re.exec('123');
    expect(result).not.toBeNull();
    if (result && result.isMatch) {
      expect(result.id).toBe('123');
    }
  });

  // CHK-004: No generic — safety net still captures
  test('no generic: raw without generic still captures via safety net', () => {
    const re = rx().raw('(?<id>\\d+)').compile();
    const result = re.exec('456');
    expect(result).not.toBeNull();
    if (result && result.isMatch) {
      expect(result.id).toBe('456');
    }
  });

  // CHK-005a: Generic mismatch — type parameter says wrong name, raw string has id
  test('generic mismatch: raw<{wrong:string}> but raw string has (?<id>...) still works', () => {
    const re = rx().raw<{ wrong: string }>('(?<id>\\d+)').compile();
    const result = re.exec('789');
    expect(result).not.toBeNull();
    if (result && result.isMatch) {
      // The actual capture 'id' is extracted from raw string and assigned
      expect(result.id).toBe('789');
    }
  });

  // CHK-005b: Failed match — all raw captures undefined
  test('failed match: all raw captures are undefined', () => {
    const re = rx().raw<{ id: string }>('(?<id>\\d+)').compile();
    const result = re.exec('abc');
    expect(result).not.toBeNull();
    if (result && !result.isMatch) {
      expect(result.id).toBeUndefined();
    }
  });

  // CHK-005c: Multiple raw calls with different captures
  test('multiple raw: two .raw() calls with different captures', () => {
    const re = rx()
      .raw<{ word: string }>('(?<word>[a-z]+)')
      .raw<{ digit: string }>('(?<digit>\\d+)')
      .compile();
    const result = re.exec('abc42');
    expect(result).not.toBeNull();
    if (result && result.isMatch) {
      expect(result.word).toBe('abc');
      expect(result.digit).toBe('42');
    }
  });

  // CHK-005d: Raw + capture combination
  test('raw + capture: combination of .raw() and .capture()', () => {
    const re = rx()
      .capture('greeting', rx().literal('hi'))
      .raw<{ name: string }>('(?<name>\\w+)')
      .compile();
    const result = re.exec('hiJohn');
    expect(result).not.toBeNull();
    if (result && result.isMatch) {
      expect(result.greeting).toBe('hi');
      expect(result.name).toBe('John');
    }
  });

  // CHK-005e: Global flag — raw captures in iteration
  test('global flag: raw captures in each iteration', () => {
    const re = rx()
      .raw<{ value: string }>('(?<value>\\d+)')
      .global()
      .compile();
    const results = [...(re.exec('123 456 789') as Iterable<unknown>)];
    expect(results).toHaveLength(3);
    const values = results.map((r: any) => r.value);
    expect(values).toEqual(['123', '456', '789']);
  });
});
