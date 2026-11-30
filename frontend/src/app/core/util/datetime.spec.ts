import { datetimeLocalToUtcIso, parseApiDate, toDatetimeLocalValue } from './datetime';

describe('datetime helpers', () => {
  it('reads naive API datetimes as UTC', () => {
    expect(parseApiDate('2026-11-10T09:30:00').toISOString()).toBe('2026-11-10T09:30:00.000Z');
  });

  it('respects an explicit offset if one is present', () => {
    expect(parseApiDate('2026-11-10T11:30:00+02:00').toISOString()).toBe('2026-11-10T09:30:00.000Z');
  });

  it('converts a local datetime-local value to UTC with Z', () => {
    const local = new Date(2026, 10, 10, 9, 30, 15); // local time
    const value = '2026-11-10T09:30:15';
    expect(datetimeLocalToUtcIso(value)).toBe(local.toISOString().replace('.000Z', 'Z'));
  });

  it('round-trips API value -> form value -> API value', () => {
    const api = '2026-03-29T01:15:30';
    expect(datetimeLocalToUtcIso(toDatetimeLocalValue(api))).toBe(`${api}Z`);
  });

  it('rejects an unparseable local value', () => {
    expect(() => datetimeLocalToUtcIso('nope')).toThrow();
  });
});
