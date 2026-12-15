import { describe, expect, it } from 'vitest';
import { parseDone, parseSeen } from '../../src/ui/hintstore';

describe('hint storage', () => {
  it('reads the spotlight hints and ignores a first-time list left under the shared key', () => {
    expect(parseDone('{"cops":true,"crew":true}')).toEqual({ cops: true, crew: true });
    expect(parseDone('["city","raid"]')).toEqual({});
    expect(parseDone('{"0":"city","cops":true}')).toEqual({ cops: true });
    expect(parseDone(null)).toEqual({});
    expect(parseDone('not json')).toEqual({});
  });

  it('reads the first-time hints from their own key, else carries over the old list', () => {
    expect([...parseSeen('["lots"]', '["city"]')]).toEqual(['lots']);
    expect([...parseSeen(null, '["city","raid"]')]).toEqual(['city', 'raid']);
    expect([...parseSeen(null, '{"cops":true}')]).toEqual([]);
    expect([...parseSeen(null, null)]).toEqual([]);
  });
});
