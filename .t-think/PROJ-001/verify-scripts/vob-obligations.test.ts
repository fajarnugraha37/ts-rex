import { expect, test, describe } from 'bun:test';
import { rx } from '../../../src/index';

// VOB-001: Property existence
describe('VOB-001: Property existence', () => {
  test('single key exists as property', () => {
    const result = rx().raw<{ id: string }>('(?<id>\\\d+)').compile().exec('123')!;
    expect(result.isMatch).toBe(true);
    expect(result).toHaveProperty('id');
    expect(result.id).toBe('123');
  });

  test('multiple keys all exist as own enumerable properties', () => {
    const result = rx().raw<{ a: string; b: string }>('(?<a>\\\d+)-(?<b>\\\w+)').compile().exec('42-hello')!;
    expect(result.isMatch).toBe(true);
    expect(result).toHaveProperty('a');
    expect(result).toHaveProperty('b');
    expect(Object.keys(result)).toContain('a');
    expect(Object.keys(result)).toContain('b');
  });
});

// VOB-002: Type correctness
describe('VOB-002: Type correctness', () => {
  test('capture value is a string', () => {
    const result = rx().raw<{ id: string }>('(?<id>\\\d+)').compile().exec('123')!;
    expect(result.isMatch).toBe(true);
    expect(typeof result.id).toBe('string');
    expect(result.id).toBe('123');
  });
});

// OBL-003: _extractCaptureNames processes raw nodes
describe('OBL-003: _extractCaptureNames processes raw nodes', () => {
  test('raw capture works for single raw node', () => {
    const result = rx().raw<{ x: string }>('(?<x>\\\d+)').compile().exec('789')!;
    expect(result.isMatch).toBe(true);
    expect(result.x).toBe('789');
  });

  test('nested raw node capture works', () => {
    const result = rx().group(rx().raw<{ x: string }>('(?<x>\\\d+)')).compile().exec('456')!;
    expect(result.isMatch).toBe(true);
    expect(result.x).toBe('456');
  });
});

// OBL-004: MatchResultClass safety net
describe('OBL-004: Safety net copies remaining match.groups', () => {
  test('undeclared captures appear via safety net', () => {
    const result = rx().raw('(?<x>\\\d+)').compile().exec('42')!;
    expect(result.isMatch).toBe(true);
    expect((result as any).x).toBe('42');
  });

  test('mixed declared and undeclared both populated', () => {
    const result = rx().raw<{ a: string }>('(?<a>\\\d+)-(?<b>\\\w+)').compile().exec('42-hello')!;
    expect(result.isMatch).toBe(true);
    expect(result.a).toBe('42');
    expect((result as any).b).toBe('hello');
  });
});

// OBL-005: Failed match - raw captures undefined
describe('OBL-005: Failed match - raw captures undefined', () => {
  test('single raw capture undefined on failure', () => {
    const r = rx().raw<{ id: string }>('(?<id>\\\d+)').compile().exec('abc');
    expect(r.isMatch).toBe(false);
    expect((r as any).id).toBeUndefined();
  });

  test('multiple raw captures all undefined on failure', () => {
    const r = rx().raw<{ a: string; b: string }>('(?<a>.)(?<b>.)').compile().exec('');
    expect(r.isMatch).toBe(false);
    expect((r as any).a).toBeUndefined();
    expect((r as any).b).toBeUndefined();
  });
});

// OBL-007: Multiple raw nodes
describe('OBL-007: Multiple raw nodes', () => {
  test('two raw nodes', () => {
    const result = rx().raw<{ a: string }>('(?<a>\\\d+)').raw<{ b: string }>('(?<b>\\\w+)').compile().exec('42hi')!;
    expect(result.isMatch).toBe(true);
    expect(result.a).toBe('42');
    expect(result.b).toBe('hi');
  });

  test('three chained raw nodes', () => {
    const result = rx().raw<{ a: string }>('(?<a>.)').raw<{ b: string }>('(?<b>.)').raw<{ c: string }>('(?<c>.)').compile().exec('xyz')!;
    expect(result.isMatch).toBe(true);
    expect(result.a).toBe('x');
    expect(result.b).toBe('y');
    expect(result.c).toBe('z');
  });
});

// OBL-008: Raw + capture combination
describe('OBL-008: Raw + capture combination', () => {
  test('capture then raw', () => {
    const result = rx().capture('g', rx().literal('hi')).raw<{ n: string }>('(?<n>\\\w+)').compile().exec('hiJohn')!;
    expect(result.isMatch).toBe(true);
    expect(result.g).toBe('hi');
    expect(result.n).toBe('John');
  });

  test('raw then capture', () => {
    const result = rx().raw<{ p: string }>('(?<p>hello)').capture('s', rx().literal('world')).compile().exec('helloworld')!;
    expect(result.isMatch).toBe(true);
    expect(result.p).toBe('hello');
    expect(result.s).toBe('world');
  });
});
