import { expect, test, describe } from 'bun:test';
import { rx } from '../../../src/index';

/**
 * FAL-002: Coba buktikan bahwa ada regression pada .capture() existing
 * Strategy: Test bahwa .capture() STILL works correctly after raw changes.
 */

describe('FAL-002: Falsification - regression on existing .capture()', () => {
  test('FAL-002.1: simple capture still works', () => {
    const result = rx()
      .capture('name', rx().literal('hello'))
      .compile()
      .exec('hello')!;
    expect(result.isMatch).toBe(true);
    expect(result.name).toBe('hello');
  });

  test('FAL-002.2: multiple captures still work', () => {
    const result = rx()
      .capture('a', rx().literal('x'))
      .capture('b', rx().literal('y'))
      .compile()
      .exec('xy')!;
    expect(result.isMatch).toBe(true);
    expect(result.a).toBe('x');
    expect(result.b).toBe('y');
  });

  test('FAL-002.3: capture with quantifier still works', () => {
    const result = rx()
      .capture('digits', rx().oneOrMore(rx().digit()))
      .compile()
      .exec('12345')!;
    expect(result.isMatch).toBe(true);
    expect(result.digits).toBe('12345');
  });

  test('FAL-002.4: same capture name in capture() and raw()', () => {
    const result = rx()
      .capture('id', rx().literal('old'))
      .raw<{ id: string }>('(?<id>\\\d+)')
      .compile()
      .exec('newvalue')!;
    expect(result.isMatch).toBe(true);
    // raw should win since it matches the actual regex group
    expect(result.id).toBe('newvalue');
  });

  test('FAL-002.5: no captures fast path still works', () => {
    const result = rx()
      .literal('hello')
      .compile()
      .exec('hello')!;
    expect(result.isMatch).toBe(true);
    expect(result.match).toBe('hello');
    expect(Object.keys(result)).toEqual(['isMatch', 'match']);
  });
});
