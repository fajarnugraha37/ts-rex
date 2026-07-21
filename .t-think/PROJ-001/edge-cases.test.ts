import { expect, test, describe } from 'bun:test';
import { rx } from '../../src/index';

describe('raw<T>() edge cases', () => {
  test('raw in quantifier children', () => {
    // Quantifier wraps raw in children, _extractCaptureNames recurses into children
    // But raw type is never handled, so captures in children are also missed
    const compiled = rx().oneOrMore(rx().raw<{ id: string }>('(?<id>\\d+)')).compile();
    const result = compiled.exec('123');
    
    console.log('[QUANT-RAW] pattern:', compiled.pattern);
    console.log('[QUANT-RAW] keys:', Object.keys(result));
    
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
  });

  test('raw in group children', () => {
    const compiled = rx().group(rx().raw<{ id: string }>('(?<id>\\d+)')).compile();
    const result = compiled.exec('123');
    
    console.log('[GROUP-RAW] pattern:', compiled.pattern);
    console.log('[GROUP-RAW] keys:', Object.keys(result));
    
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
  });

  test('raw with sticky flag', () => {
    const compiled = rx()
      .raw<{ id: string }>('(?<id>\\d+)')
      .sticky()
      .compile();
    
    const result = compiled.exec('123');
    console.log('[STICKY] keys:', Object.keys(result));
    expect(Object.prototype.hasOwnProperty.call(result, 'id')).toBe(false);
  });

  test('raw with multiple raw nodes', () => {
    const compiled = rx()
      .raw<{ a: string }>('(?<a>\\d)')
      .raw<{ b: string }>('(?<b>\\d)')
      .compile();
    
    // Type is now { a: string } & { b: string } = { a: string; b: string }
    const result = compiled.exec('12');
    console.log('[MULTI-RAW] keys:', Object.keys(result));
    
    expect(Object.prototype.hasOwnProperty.call(result, 'a')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(result, 'b')).toBe(false);
  });

  test('capture inside raw - still only type, no runtime', () => {
    // Using raw<{nested: string}>('(?<nested>...)') - same gap
    const b = rx().capture('outer', rx().oneOrMore(rx().raw<{nested: string}>('(?<nested>\\w)')));
    const compiled = b.compile();
    const result = compiled.exec('abc');
    
    console.log('[NESTED] pattern:', compiled.pattern);
    console.log('[NESTED] keys:', Object.keys(result));
    console.log('[NESTED] outer:', (result as any).outer);
    console.log('[NESTED] nested:', (result as any).nested);
    
    // outer is from .capture() which uses 'capture' AST node - should work
    expect(Object.prototype.hasOwnProperty.call(result, 'outer')).toBe(true);
    // nested is from .raw() inside - should be missing at runtime
    expect(Object.prototype.hasOwnProperty.call(result, 'nested')).toBe(false);
  });
});
