import { describe, expect, it } from 'vitest';
import { isCountedDay } from './streak';

describe('which days count towards averages and goal days', () => {
  const day = (date: string, protein: number, count = 3) => ({ date, count, protein });
  it('past days with something logged always count, even a bad one', () => {
    expect(isCountedDay(day('2026-12-09', 40), 160, '2026-12-10')).toBe(true);
  });
  it('days with nothing logged never count', () => {
    expect(isCountedDay(day('2026-12-09', 0, 0), 160, '2026-12-10')).toBe(false);
  });
  it('today only counts once it reaches 75% of the goal — a half-eaten day is not a bad day', () => {
    expect(isCountedDay(day('2026-12-10', 98), 160, '2026-12-10')).toBe(false);
    expect(isCountedDay(day('2026-12-10', 120), 160, '2026-12-10')).toBe(true);
  });
  it('the future never counts', () => {
    expect(isCountedDay(day('2026-12-11', 200), 160, '2026-12-10')).toBe(false);
  });
});
