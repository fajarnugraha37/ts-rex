import { expect, test, describe } from 'bun:test';
import { rx } from '../../src/index';

describe('raw<T>() runtime vs type consistency', () => {
  // === PRIMARY GAP DEMONSTRATION ===
  
  test('GAP: raw<T>() with generic but no AST capture node - property MISSING at runtime', () => {
    // TypeScript type: result.id is string
    // Runtime: result.id is undefined, not an own property
    const compiled = rx().raw<{ id: string }>('(?<id>\\d+)').compile();
    const result = compiled.exec('user123');
    
    console.log('[GAP] keys:', Object.keys(result));
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
    expect((result as any).id).toBeUndefined();
  });

  test('BASELINE: .capture() correctly populates runtime property', () => {
    const compiled = rx().capture('id', rx().oneOrMore(rx().digit())).compile();
    const result = compiled.exec('user123');
    
    // Check the native regex match directly
    const nativeMatch = compiled.toRegExp().exec('user123');
    console.log('[BASE] native groups:', nativeMatch?.groups);
    console.log('[BASE] result keys:', Object.keys(result));
    
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(true);
    expect((result as any).id).toBe('123');
  });

  test('raw() without generic (default) - consistent: no capture properties', () => {
    const compiled = rx().raw('(?<id>\\d+)').compile();
    const result = compiled.exec('user123');
    
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
    expect((result as any).id).toBeUndefined();
  });

  test('raw<T>() with hasIndices (complex path) - still missing', () => {
    const compiled = rx()
      .raw<{ id: string }>('(?<id>\\d+)')
      .withIndices()
      .compile();
    
    const result = compiled.exec('user123');
    console.log('[INDICES] keys:', Object.keys(result));
    
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
    expect((result as any).id).toBeUndefined();
  });

  test('raw<T>() with global flag - each match missing properties', () => {
    const compiled = rx()
      .raw<{ num: string }>('(?<num>\\d)')
      .global()
      .compile();
    
    const matches = Array.from(compiled.exec('a1b2c3'));
    console.log('[GLOBAL] first match keys:', Object.keys(matches[0]));
    
    expect(Object.prototype.hasOwnProperty.call(matches[0], 'num')).toBe(false);
    expect((matches[0] as any).num).toBeUndefined();
  });

  test('raw<{}> with empty generic is consistent', () => {
    const compiled = rx().raw<{}>('(?<id>\\d+)').compile();
    const result = compiled.exec('user123');
    
    expect(result).not.toBeNull();
    if (result && typeof result === 'object' && 'isMatch' in result) {
      const r = result as any;
      console.log('[EMPTY] keys:', Object.keys(r));
      expect(Object.prototype.hasOwnProperty.call(r, 'id')).toBe(false);
    }
  });

  test('raw<T>() with multiple captures - all missing at runtime', () => {
    const compiled = rx()
      .raw<{ first: string; last: string }>('(?<first>\\w+)_(?<last>\\w+)')
      .compile();
    
    const result = compiled.exec('john_doe');
    console.log('[MULTI] keys:', Object.keys(result));
    
    expect(Object.prototype.hasOwnProperty.call(result, 'first')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(result, 'last')).toBe(false);
    expect((result as any).first).toBeUndefined();
    expect((result as any).last).toBeUndefined();
  });

  // === VERIFY NATIVE REGEX BEHAVIOR ===
  
  test('native RegExp correctly captures from raw pattern', () => {
    const native = /(?<id>\d+)/;
    const match = native.exec('user123');
    console.log('[NATIVE] groups:', match?.groups);
    expect(match?.groups?.id).toBe('123');
  });

  // === TYPE-LEVEL TESTS ===
  
  test('type inference via _test_addCapture shows expected pattern', () => {
    // _test_addCapture simulates how raw<T>() would add type info
    const b = rx()._test_addCapture<'id'>();
    const compiled = b.compile();
    const result = compiled.exec('test');
    
    // _test_addCapture only adds type info, no AST node
    // So at runtime, there's no capture group at all
    // TypeScript thinks id exists, but runtime never has it
    console.log('[TYPEONLY] keys:', Object.keys(result));
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
  });
});
