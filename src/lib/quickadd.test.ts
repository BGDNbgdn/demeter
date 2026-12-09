import { describe, expect, it } from 'vitest';
import type { MealLogEntry } from '../types';
import { buildManualLogEntry, isManualEntry, recentManualEntries } from './logging';

const quick = (name: string, calories: number, protein: number, createdAt: number, extra: Partial<MealLogEntry> = {}): MealLogEntry => ({
  ...buildManualLogEntry({ date: '2026-12-08', mealType: 'dinner', name, macros: { calories, protein, carbs: 40, fat: 20, fiber: 0 } }, createdAt), ...extra,
});
const food = (id: string, createdAt: number): MealLogEntry => ({ ...quick('Chicken', 200, 30, createdAt), id, foodId: 'chicken', consumedWeightG: 150 });

describe('quick entries (just calories and macros, no food)', () => {
  it('a quick entry has no food or recipe behind it', () => {
    expect(isManualEntry(quick('Restaurant dinner', 900, 40, 1))).toBe(true);
    expect(isManualEntry(food('f', 1))).toBe(false);
    expect(isManualEntry({ ...quick('Lasagne portion', 500, 25, 1), recipeId: 'r1' })).toBe(false);
  });

  it('lists the latest distinct ones to reuse, newest first, never foods', () => {
    const logs = [
      quick('Restaurant dinner', 900, 40, 10), food('f1', 11), quick('Restaurant dinner', 900, 40, 20), // same again: counts once
      quick('Restaurant dinner', 1100, 45, 30), quick('Office lunch', 650, 30, 5),
    ];
    const recent = recentManualEntries(logs);
    expect(recent.map(e => [e.name, e.calories])).toEqual([['Restaurant dinner', 1100], ['Restaurant dinner', 900], ['Office lunch', 650]]);
  });

  it('is limited, and empty when there are none', () => {
    const many = Array.from({ length: 12 }, (_, i) => quick(`Meal ${i}`, 500 + i, 30, i));
    expect(recentManualEntries(many, 5)).toHaveLength(5);
    expect(recentManualEntries([food('f', 1)])).toEqual([]);
  });
});
