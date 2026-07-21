import { expect, test, describe } from 'bun:test';
import { rx } from '../../../src/index';

/**
 * FAL-003: Coba buktikan bahwa safety net menyebabkan duplicate property names
 * Strategy: Test skenario di mana groupNames dan safety net overlap.
 */

describe('FAL-003: Falsification - safety net duplicate properties', () => {
  test('FAL-003.1: no duplicate property when name in both groupNames and native groups', () => {
    const result = rx()
      .raw<{ id: string }>('(?<id>\\\d+)')
      .compile()
      .exec('42')!;
    expect(result.isMatch).toBe(true);
    expect(result.id).toBe('42');
    const keys = Object.keys(result);
    const idCount = keys.filter(k => k === 'id').length;
    expect(idCount).toBe(1);
  });

  test('FAL-003.2: safety net captures undeclared groups', () => {
    const result = rx()
      .raw('(?<undeclared>\\\d+)')
      .compile()
      .exec('99')!;
    expect(result.isMatch).toBe(true);
    expect((result as any).undeclared).toBe('99');
  });

  test('FAL-003.3: mixed capture + raw(no generic) - safety net handles raw side', () => {
    const result = rx()
      .capture('declared', rx().literal('a'))
      .raw('(?<rawCapture>\\\w+)')
      .compile()
      .exec('ahello')!;
    expect(result.isMatch).toBe(true);
    expect(result.declared).toBe('a');
    expect((result as any).rawCapture).toBe('hello');
    expect(Object.keys(result)).toContain('declared');
    expect(Object.keys(result)).toContain('rawCapture');
  });

  test('FAL-003.4: safety net does not add undefined properties', () => {
    const result = rx()
      .raw('(?<a>\\\d+)')
      .compile()
      .exec('7')!;
    expect(result.isMatch).toBe(true);
    expect((result as any).a).toBe('7');
    const entries = Object.entries(result);
    const undefinedEntries = entries.filter(([_, v]) => v === undefined);
    expect(undefinedEntries).toHaveLength(0);
  });
});
