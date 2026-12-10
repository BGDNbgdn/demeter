import { describe, expect, it } from 'vitest';
import type { Food, MealLogEntry, Recipe } from '../types';
import { makeBatch, startCook } from './cook';
import { cookedAgo, cookedMeals, finishedMeal, justCooked, leftLabel, recentlyCooked } from './cooked';
import { buildLogEntry } from './logging';
import { emptyDraft, ingredientFromFood, recipeFromDraft } from './recipes';
import { parseBackup } from '../db/backup';

const chicken: Food = {
  id: 'chicken', name: 'Chicken breast, raw', category: 'protein', proteinPer100g: 22, carbsPer100g: 0, fatPer100g: 2, caloriesPer100g: 110, isLiquid: false,
  nutritionBasis: 'raw', source: 'builtin', createdAt: 1, updatedAt: 1,
};

/** 1000 g raw → 800 g cooked, made as `portions` portions. */
function dish(id: string, name: string, extra: Partial<Recipe> = {}, portions = 4, cooked: number | null = 800): Recipe {
  const d = emptyDraft();
  d.id = id; d.name = name; d.portions = portions; d.cookedTotalWeightG = cooked;
  d.ingredients = [ingredientFromFood(chicken, 1000)];
  return { ...recipeFromDraft(d), ...extra };
}
/** A dish cooked on `date`: what pressing Cooked in the Cook sheet does. */
function cookedOn(r: Recipe, date: string): Recipe {
  const lines = startCook(r, [], id => (id === 'chicken' ? chicken : undefined));
  const batch = makeBatch(r, lines, { cookedTotalG: r.cookedTotalWeightG ?? null, portions: r.portions ?? 1, date });
  return justCooked({ ...r, batch }, date);
}
const ate = (recipeId: string, date: string, grams: number): MealLogEntry => ({
  ...buildLogEntry({ date, mealType: 'dinner', recipeId, name: 'x', consumedWeightG: grams, per100: { protein: 20, carbs: 0, fat: 2, calories: 100, fiber: 0 } }),
});

describe('cooked: the dishes you have right now', () => {
  it('only recipes you cooked are on the list, oldest first, with their portions left', () => {
    const a = cookedOn(dish('a', 'Chicken rice'), '2026-12-08');
    const b = cookedOn(dish('b', 'Chili'), '2026-12-06');
    const never = dish('c', 'Lasagne');
    const list = cookedMeals([a, b, never], [], '2026-12-10');
    expect(list.map(m => m.recipe.id)).toEqual(['b', 'a']);
    expect(list[0]).toMatchObject({ cookedOn: '2026-12-06', left: 4, ageDays: 4 });
    expect(list[1].ageDays).toBe(2);
  });

  it('what you log since you cooked it is taken off; portions of other dishes or before it are not', () => {
    const a = cookedOn(dish('a', 'Chicken rice'), '2026-12-08'); // 800 g = 4 portions of 200 g
    const logs = [ate('a', '2026-12-08', 200), ate('a', '2026-12-09', 100), ate('b', '2026-12-09', 800), ate('a', '2026-12-01', 600)];
    expect(cookedMeals([a], logs, '2026-12-10')[0].left).toBe(2.5); // 800 g, 300 g eaten, 200 g portions
  });

  it('drops off the list by itself when it is all eaten', () => {
    const a = cookedOn(dish('a', 'Chicken rice'), '2026-12-08');
    expect(cookedMeals([a], [ate('a', '2026-12-08', 800)], '2026-12-10')).toEqual([]);
    expect(cookedMeals([a], [ate('a', '2026-12-08', 900)], '2026-12-10')).toEqual([]); // ate more than the batch
  });

  it('three portions of a dish that does not divide evenly still count as finished', () => {
    const a = cookedOn(dish('a', 'Soup', {}, 3, 1000), '2026-12-08'); // portion = 333.3 g
    const logs = [ate('a', '2026-12-08', 333.3), ate('a', '2026-12-08', 333.3), ate('a', '2026-12-09', 333.3)];
    expect(cookedMeals([a], logs, '2026-12-10')).toEqual([]);
  });

  it('a dish you never weighed counts by its raw weight, like logging does', () => {
    const a = cookedOn(dish('a', 'Chicken', {}, 4, null), '2026-12-08'); // 1000 g raw / 4 = 250 g
    const m = cookedMeals([a], [ate('a', '2026-12-09', 250)], '2026-12-10')[0];
    expect(m.left).toBe(3);
  });

  it('marking it finished takes it off the list without touching the batch', () => {
    const a = cookedOn(dish('a', 'Chicken rice'), '2026-12-08');
    const done = finishedMeal(a);
    expect(cookedMeals([done], [], '2026-12-10')).toEqual([]);
    expect(done.batch).toEqual(a.batch);
    expect(done.cookedOn).toBeUndefined();
  });

  it('cooking again starts a fresh batch: earlier logs no longer count', () => {
    const first = cookedOn(dish('a', 'Chicken rice'), '2026-12-01');
    const logs = [ate('a', '2026-12-02', 800)];
    expect(cookedMeals([first], logs, '2026-12-10')).toEqual([]);
    const again = cookedOn(first, '2026-12-09'); // Cook again = a new batch
    expect(cookedMeals([again], logs, '2026-12-10')[0].left).toBe(4);
  });

  it('"cook again" suggestions: dishes you cooked before that are not on the list, newest first', () => {
    const a = finishedMeal(cookedOn(dish('a', 'Chicken rice'), '2026-12-05'));
    const b = finishedMeal(cookedOn(dish('b', 'Chili'), '2026-12-07'));
    const c = cookedOn(dish('c', 'Soup'), '2026-12-08'); // on the list already
    const never = dish('d', 'Lasagne');
    expect(recentlyCooked([a, b, c, never], [], '2026-12-10').map(r => r.id)).toEqual(['b', 'a']);
  });

  it('says how much is left', () => {
    expect(leftLabel(4)).toBe('4 portions left');
    expect(leftLabel(1)).toBe('1 portion left');
    expect(leftLabel(2.5)).toBe('2.5 portions left');
    expect(leftLabel(0.5)).toBe('half a portion left');
  });

  it('says how long ago', () => {
    expect(cookedAgo('2026-12-10', '2026-12-10')).toBe('today');
    expect(cookedAgo('2026-12-09', '2026-12-10')).toBe('yesterday');
    expect(cookedAgo('2026-12-05', '2026-12-10')).toBe('5 days ago');
    expect(cookedAgo('2026-11-01', '2026-12-10')).toMatch(/1 Nov/);
  });

  it('survives a backup', () => {
    const a = cookedOn(dish('a', 'Chicken rice'), '2026-12-08');
    const r = parseBackup(JSON.stringify({ app: 'Demeter', schemaVersion: 3, data: { recipes: [a, { ...a, id: 'b', cookedOn: 'yesterday' }] } }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.recipes.map(x => x.cookedOn)).toEqual(['2026-12-08', undefined]);
  });
});
