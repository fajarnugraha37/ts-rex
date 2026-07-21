import { expect, test, describe } from 'bun:test';
import { rx } from '../../../src/index';

/**
 * FAL-001: Coba buktikan bahwa .raw<T>() TIDAK mengembalikan captures (gap masih ada)
 * Strategy: Coba berbagai skenario untuk menemukan kasus di mana capture tidak muncul.
 * Jika SEMUA skenario pass, maka FAL-001 REFUTED (gap sudah ditutup).
 */

describe('FAL-001: Falsification - raw<T>() gap still exists', () => {
  test('FAL-001.1: single capture with generic parameter', () => {
    const result = rx()
      .raw<{ id: string }>('(?<id>\\\d+)')
      .compile()
      .exec('123')!;
    expect(result.isMatch).toBe(true);
    expect(result.id).toBe('123');
  });

  test('FAL-001.2: multiple captures in single raw string', () => {
    const result = rx()
      .raw<{ first: string; last: string }>('(?<first>\\\w+)-(?<last>\\\w+)')
      .compile()
      .exec('john-doe')!;
    expect(result.isMatch).toBe(true);
    expect(result.first).toBe('john');
    expect(result.last).toBe('doe');
  });

  test('FAL-001.3: raw without actual captures in string body', () => {
    const result = rx()
      .raw<{}>('hello')
      .compile()
      .exec('hello')!;
    expect(result.isMatch).toBe(true);
    expect(result.match).toBe('hello');
  });

  test('FAL-001.4: all declared keys exist as own enumerable properties', () => {
    const result = rx()
      .raw<{ a: string; b: string; c: string }>('(?<a>.)(?<b>.)(?<c>.)')
      .compile()
      .exec('xyz')!;
    expect(result.isMatch).toBe(true);
    expect(result.a).toBe('x');
    expect(result.b).toBe('y');
    expect(result.c).toBe('z');
    const keys = Object.keys(result);
    expect(keys).toContain('a');
    expect(keys).toContain('b');
    expect(keys).toContain('c');
  });
});
