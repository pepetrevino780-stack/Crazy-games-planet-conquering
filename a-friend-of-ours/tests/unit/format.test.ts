import { describe, expect, it } from 'vitest';
import { formatMoney, formatRate } from '../../src/sim/formulas';

describe('§5.5 number formatting', () => {
  it('shows whole dollars below a thousand', () => {
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(999.99)).toBe('$999');
    expect(formatMoney(-42)).toBe('-$42');
  });
  it('uses three significant digits with suffixes', () => {
    expect(formatMoney(1000)).toBe('$1.00K');
    expect(formatMoney(12345)).toBe('$12.3K');
    expect(formatMoney(123456)).toBe('$123K');
    expect(formatMoney(1234567)).toBe('$1.23M');
    expect(formatMoney(2.5e9)).toBe('$2.50B');
  });
  it('truncates instead of rounding up, so prices never read low', () => {
    expect(formatMoney(1999)).toBe('$1.99K');
    expect(formatMoney(999999)).toBe('$999K');
  });
  it('uses a decimal comma in Spanish', () => {
    expect(formatMoney(1500, 'es')).toBe('$1,50K');
  });
  it('handles infinity', () => {
    expect(formatMoney(Infinity)).toBe('$∞');
  });
  it('shows small income with one decimal', () => {
    expect(formatRate(0.15)).toBe('$0.1');
    expect(formatRate(2.25, 'es')).toBe('$2,2');
    expect(formatRate(0)).toBe('$0');
    expect(formatRate(12)).toBe('$12');
  });
});
