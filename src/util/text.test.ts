import { describe, expect, it } from 'vitest';
import { parseLocaleNumber, transliterateCyrillic } from './text';

describe('text and locale helpers', () => {
  it('transliterates Cyrillic to readable ASCII Latin', () => {
    expect(transliterateCyrillic('ВРУ-1 Насос №2 (ЩО)')).toBe('VRU-1 Nasos No.2 (ShchO)');
    expect(transliterateCyrillic('MDB-01')).toBe('MDB-01');
  });

  it('parses both English thousands commas and Russian decimal commas safely', () => {
    expect(parseLocaleNumber('2,500')).toBe(2500);
    expect(parseLocaleNumber('12,50,000')).toBe(1250000);
    expect(parseLocaleNumber('1,250.5')).toBe(1250.5);
    expect(parseLocaleNumber('0,85')).toBe(0.85);
    expect(parseLocaleNumber('0,193')).toBe(0.193);
    expect(parseLocaleNumber('1,5')).toBe(1.5);
    expect(parseLocaleNumber('1 500,5')).toBe(1500.5);
    expect(parseLocaleNumber('−5,25')).toBe(-5.25);
    expect(parseLocaleNumber('')).toBeUndefined();
    expect(Number.isNaN(parseLocaleNumber('abc'))).toBe(true);
  });
});
