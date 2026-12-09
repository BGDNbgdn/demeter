import { describe, expect, it } from 'vitest';
import type { Food, PantryItem } from '../types';
import { BUILTIN_FOODS as FOODS } from '../data';
import { defaultPlace, pantryItemForFood, placeOf, shoppingList, starterFoods } from './kitchen';
import { startCook } from './cook';

const food = (id: string, name: string, extra: Partial<Food> = {}): Food => ({
  id, name, category: 'custom', proteinPer100g: 5, carbsPer100g: 10, fatPer100g: 1, caloriesPer100g: 70, isLiquid: false,
  nutritionBasis: 'as-packaged', source: 'imported', createdAt: 1, updatedAt: 1, ...extra,
});
const item = (id: string, extra: Partial<PantryItem> = {}): PantryItem => ({ id, name: id, createdAt: 1, updatedAt: 1, ...extra });

describe('fridge and pantry', () => {
  it('items saved before the pantry existed are in the fridge', () => {
    expect(placeOf(item('old'))).toBe('fridge');
    expect(placeOf(item('x', { place: 'pantry' }))).toBe('pantry');
  });

  it('finds an item by food, optionally only in one place', () => {
    const list = [item('a', { foodId: 'rice', place: 'pantry' }), item('b', { foodId: 'ham' })];
    expect(pantryItemForFood(list, 'rice')?.id).toBe('a');
    expect(pantryItemForFood(list, 'rice', 'pantry')?.id).toBe('a');
    expect(pantryItemForFood(list, 'rice', 'fridge')).toBeUndefined();
    expect(pantryItemForFood(list, 'ham', 'fridge')?.id).toBe('b');
    expect(pantryItemForFood(list, 'ham', 'pantry')).toBeUndefined();
  });

  describe('where a food probably lives', () => {
    it('dry goods go to the pantry', () => {
      expect(defaultPlace(food('1', 'Pâtes Barilla', { brand: 'Barilla', genericName: 'Pasta' }))).toBe('pantry');
      expect(defaultPlace(food('2', 'Riz basmati Taureau Ailé'))).toBe('pantry');
      expect(defaultPlace(food('3', 'Pain de mie complet Harry\'s'))).toBe('pantry');
      expect(defaultPlace(food('4', 'Lentilles vertes Bonduelle'))).toBe('pantry');
      expect(defaultPlace(food('5', 'Peanut butter crunchy'))).toBe('pantry');
      expect(defaultPlace(food('6', 'Nutella'))).toBe('pantry');
      expect(defaultPlace(food('7', 'Pâte à tartiner noisettes'))).toBe('pantry');
    });
    it('fresh food stays in the fridge, and unknown things default to it', () => {
      expect(defaultPlace(food('1', 'Skyr nature Arla', { genericName: 'Skyr' }))).toBe('fridge');
      expect(defaultPlace(food('2', 'Jambon supérieur Auchan'))).toBe('fridge');
      expect(defaultPlace(food('3', 'Something unrecognisable'))).toBe('fridge');
      expect(defaultPlace(undefined)).toBe('fridge');
    });
    it('built-in foods follow their category, with butter and ice cream the exceptions', () => {
      const byName = (n: string) => FOODS.find(f => f.name === n) as Food;
      expect(defaultPlace(byName('White rice (long-grain), dry'))).toBe('pantry');
      expect(defaultPlace(byName('Pasta (spaghetti, penne, etc.), dry'))).toBe('pantry');
      expect(defaultPlace(byName('White bread'))).toBe('pantry');
      expect(defaultPlace(byName('Olive oil'))).toBe('pantry');
      expect(defaultPlace(byName('Whey protein powder (typical, 80% protein)'))).toBe('pantry');
      expect(defaultPlace(byName('Butter, salted'))).toBe('fridge');
      expect(defaultPlace(byName('Ice cream, chocolate'))).toBe('fridge');
      expect(defaultPlace(byName('Cheddar cheese'))).toBe('fridge');
      expect(defaultPlace(byName('Whole milk (3.25%)'))).toBe('fridge');
    });
  });

  it('suggests common pantry staples to start with, dry versions only', () => {
    const names = starterFoods(FOODS, 'pantry').map(f => f.name);
    expect(names.length).toBeGreaterThanOrEqual(5);
    expect(names.some(n => /rice/i.test(n))).toBe(true);
    expect(names.some(n => /pasta/i.test(n))).toBe(true);
    expect(names.some(n => /cooked|boiled|baked/i.test(n))).toBe(false);
    expect(starterFoods(FOODS, 'fridge')).toEqual([]);
  });

  it('the shopping list knows where what you already have is', () => {
    const rice = food('rice', 'Riz basmati', { genericName: 'Rice' });
    const ham = food('ham', 'Jambon', { genericName: 'Ham' });
    const foodOf = (id: string) => [rice, ham].find(f => f.id === id);
    const pantry = [item('p1', { foodId: 'rice', name: 'Riz basmati', place: 'pantry' }), item('p2', { foodId: 'ham', name: 'Jambon' })];
    const lines = [
      { id: 'l1', week: '2026-12-07', name: 'Rice', amount: 200, unit: 'g' as const, createdAt: 1, updatedAt: 1 },
      { id: 'l2', week: '2026-12-07', name: 'Ham', amount: 100, unit: 'g' as const, createdAt: 2, updatedAt: 2 },
      { id: 'l3', week: '2026-12-07', name: 'Eggs', createdAt: 3, updatedAt: 3 },
    ];
    const list = shoppingList(lines, pantry, foodOf);
    expect(list.toBuy.map(r => r.line.name)).toEqual(['Eggs']);
    expect(list.have.map(r => [r.line.name, r.inPlace])).toEqual([['Rice', 'pantry'], ['Ham', 'fridge']]);
  });

  it('cooking picks products from the pantry too', () => {
    const rice = food('rice', 'Riz basmati', { genericName: 'Rice' });
    const lines = startCook({ ingredients: [{ id: 'i1', name: 'Rice', rawWeightG: 200, foodId: 'builtin-rice' } as never] }, [item('p1', { foodId: 'rice', place: 'pantry' })], id => (id === 'rice' ? rice : undefined));
    expect(lines[0].food?.id).toBe('rice');
  });
});
