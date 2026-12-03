import { describe, expect, it } from 'vitest';
import type { Food, PantryItem, Recipe } from '../types';
import { parseBackup } from '../db/backup';
import { estimatedCookedWeight, makeBatch, matchesFor, startCook } from './cook';
import { recipeItems, shoppingList } from './kitchen';
import { draftFromRecipe, effectiveRecipe, emptyDraft, ingredientFromFood, nutritionForPortions, portionWeightG, recipeFromDraft } from './recipes';
import { lineName, shoppingName } from './shoppingName';

const food = (id: string, name: string, protein: number, extra: Partial<Food> = {}): Food => ({
  id, name, category: 'custom', proteinPer100g: protein, carbsPer100g: 10, fatPer100g: 5, caloriesPer100g: protein * 4 + 85, isLiquid: false,
  nutritionBasis: 'as-packaged', source: 'imported', createdAt: 1, updatedAt: 1, ...extra,
});
const whiteBread = food('usda-bread', 'White bread', 9, { source: 'builtin' });
const genericHam = food('usda-ham', 'Turkey ham, sliced (extra lean)', 16, { source: 'builtin' });
const genericCheese = food('usda-cheese', 'Cheddar cheese', 25, { source: 'builtin' });
const carrefourBread = food('bread-c', 'Pain de mie Carrefour', 8, { brand: 'Carrefour' });
const auchanHam = food('ham-a', 'Jambon supérieur Auchan', 21, { brand: 'Auchan' });
const lidlHam = food('ham-l', 'Jambon Lidl', 19, { brand: 'Lidl' });
const foods = new Map([whiteBread, genericHam, genericCheese, carrefourBread, auchanHam, lidlHam].map(f => [f.id, f]));
const foodOf = (id: string) => foods.get(id);
const item = (f: Food, boughtAt: string, extra: Partial<PantryItem> = {}): PantryItem => ({ id: `p-${f.id}`, foodId: f.id, name: f.name, boughtAt, createdAt: 1, updatedAt: 1, ...extra });

/** The recipe is written BEFORE shopping, with built-in generic foods. */
function sandwich(): Recipe {
  const d = emptyDraft();
  d.name = 'Sandwich';
  d.ingredients = [ingredientFromFood(whiteBread, 80), ingredientFromFood(genericHam, 60), ingredientFromFood(genericCheese, 30)];
  return recipeFromDraft(d);
}

describe('writing a recipe before shopping', () => {
  it('generic built-in foods go on the list as plain things', () => {
    expect(recipeItems(sandwich(), foodOf).map(i => i.name)).toEqual(['Bread', 'Ham', 'Cheese']);
  });
  it('your scanned brands count as those things', () => {
    const list = shoppingList(
      recipeItems(sandwich(), foodOf).map((s, i) => ({ id: `l${i}`, week: '2026-11-30', name: s.name, amount: s.amount, unit: s.unit, createdAt: i, updatedAt: 1 })),
      [item(carrefourBread, '2026-12-01'), item(auchanHam, '2026-12-01')], foodOf,
    );
    expect(list.have.map(r => r.line.name)).toEqual(['Bread', 'Ham']);
    expect(list.toBuy.map(r => r.line.name)).toEqual(['Cheese']);
  });
  it('your own name for a line wins', () => {
    expect(lineName({ name: 'Cheddar cheese', foodId: 'usda-cheese', listName: 'Truffle cheese' }, foodOf)).toBe('Truffle cheese');
  });
  it('keeps look-alikes apart', () => {
    for (const [name, plain] of [['Coconut milk, canned', 'Coconut milk'], ['Lentil soup with ham, canned', 'Lentil soup with ham'], ['Cornbread, dry mix', 'Cornbread'], ['Rice cakes, plain (brown rice)', 'Rice cakes']] as const) {
      expect(shoppingName({ name, source: 'builtin' })).toBe(plain);
    }
  });
});

describe('cooking: picking the products', () => {
  it('picks what is in the fridge, the most recently bought first; nothing → estimate', () => {
    const lines = startCook(sandwich(), [item(carrefourBread, '2026-12-01'), item(lidlHam, '2026-11-20'), item(auchanHam, '2026-12-02')], foodOf);
    expect(lines.map(l => [l.listName, l.food?.id ?? null, l.amountG])).toEqual([['Bread', 'bread-c', 80], ['Ham', 'ham-a', 60], ['Cheese', null, 30]]);
    expect(matchesFor(sandwich().ingredients[1], [item(lidlHam, '2026-11-20'), item(auchanHam, '2026-12-02')], foodOf).map(f => f.id)).toEqual(['ham-a', 'ham-l']);
  });
  it('ignores products that ran out', () => {
    expect(startCook(sandwich(), [item(auchanHam, '2026-12-02', { deletedAt: 5 })], foodOf)[1].food).toBeNull();
  });
  it('scales amounts for a double batch', () => {
    expect(startCook(sandwich(), [], foodOf, 2).map(l => l.amountG)).toEqual([160, 120, 60]);
  });
});

describe('the cooked batch', () => {
  const cooked = () => {
    const r = sandwich();
    const lines = startCook(r, [item(carrefourBread, '2026-12-01'), item(auchanHam, '2026-12-01')], foodOf);
    return { r, batch: makeBatch(r, lines, { cookedTotalG: null, portions: 1, date: '2026-12-03' }) };
  };
  it('uses the exact products for what was picked and the recipe estimate for the rest', () => {
    const { batch } = cooked();
    expect(batch.totals.protein).toBeCloseTo(0.8 * 8 + 0.6 * 21 + 0.3 * 25, 6);
    expect(batch.ingredients.map(i => [i.name, !!i.estimated])).toEqual([['Pain de mie Carrefour', false], ['Jambon supérieur Auchan', false], ['Cheddar cheese', true]]);
    expect(batch.rawTotalWeightG).toBe(170);
  });
  it('is what gets logged, while the recipe itself is not rewritten', () => {
    const { r, batch } = cooked();
    const saved: Recipe = { ...r, batch };
    const eff = effectiveRecipe(saved);
    expect(eff.totals.protein).toBeCloseTo(batch.totals.protein);
    expect(nutritionForPortions(eff, 1).protein).toBeCloseTo(batch.totals.protein);
    expect(eff.batchStartedAt).toBe('2026-12-03');
    expect(saved.ingredients[1].name).toBe('Turkey ham, sliced (extra lean)');
    expect(effectiveRecipe(r)).toBe(r); // never cooked → the recipe as written
  });
  it('a later purchase does not change food already cooked', () => {
    const { r, batch } = cooked();
    const saved: Recipe = { ...r, batch };
    // a different ham arrives; the batch is data, not a live lookup
    expect(startCook(saved, [item(lidlHam, '2026-12-10')], foodOf)[1].food?.id).toBe('ham-l');
    expect(effectiveRecipe(saved).totals.protein).toBeCloseTo(batch.totals.protein);
  });
  it('leaves out lines set to nothing, and uses your finished weight and portions', () => {
    const r = sandwich();
    const lines = startCook(r, [], foodOf).map((l, i) => (i === 2 ? { ...l, amountG: 0 } : l));
    const b = makeBatch(r, lines, { cookedTotalG: 400, portions: 4, date: '2026-12-03' });
    expect(b.ingredients).toHaveLength(2);
    expect(b.cookedTotalWeightG).toBe(400);
    expect(portionWeightG(effectiveRecipe({ ...r, batch: b }))).toBe(100);
  });
  it('estimates the finished weight from the recipe when you do not weigh it', () => {
    expect(estimatedCookedWeight({ cookedTotalWeightG: 1750, rawTotalWeightG: 1500 }, 3000)).toBe(3500);
    expect(estimatedCookedWeight({ rawTotalWeightG: 500 }, 500)).toBeNull();
  });
  it('plain names survive editing, and a batch survives a backup round trip', () => {
    const r = sandwich();
    r.ingredients[0].listName = 'Toast bread';
    expect(recipeFromDraft(draftFromRecipe(r)).ingredients[0].listName).toBe('Toast bread');
    const { batch } = cooked();
    const parsed = parseBackup(JSON.stringify({ app: 'Demeter', schemaVersion: 3, data: { recipes: [{ ...r, batch }, { ...r, id: 'junk', batch: { cookedAt: 1 } }] } }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.recipes[0].batch?.ingredients).toHaveLength(3);
    expect(parsed.data.recipes[1].batch).toBeUndefined();
  });
});
