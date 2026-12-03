import { describe, expect, it } from 'vitest';
import type { Food, PantryItem, PlanLine, Recipe } from '../types';
import { fmtAmount, isLegacyLine, legacyItems, linesToCopy, normCode, pantryItemForBarcode, recipeItems, shoppingList, shoppingText, upsertItem } from './kitchen';
import { genericFromCategories, nameKey, shoppingName } from './shoppingName';
import { OffError, parseOffProduct, type OffProduct } from './openFoodFacts';
import { foodFromOffProduct, parsePackGrams } from './openFoodFactsPack';
import { resolveBarcode, type ScanDeps } from './pantry';

const food = (id: string, protein: number, extra: Partial<Food> = {}): Food => ({
  id, name: id, category: 'protein', proteinPer100g: protein, carbsPer100g: 0, fatPer100g: 1, caloriesPer100g: protein * 4 + 9, isLiquid: false,
  nutritionBasis: 'raw', source: 'custom', createdAt: 1, updatedAt: 1, ...extra,
});
const item = (id: string, extra: Partial<PantryItem> = {}): PantryItem => ({ id, name: id, createdAt: 1, updatedAt: 1, ...extra });

describe('pack sizes', () => {
  it.each([
    ['500 g', 500], ['1 kg', 1000], ['1,5 kg', 1500], ['2 x 125 g', 250], ['6 × 330 ml', 1980], ['1 L', 1000], ['75 cl', 750], ['Net wt 454g', 454],
  ])('parses %s', (label, grams) => expect(parsePackGrams(label)).toBe(grams));
  it('returns undefined for junk', () => {
    expect(parsePackGrams('')).toBeUndefined();
    expect(parsePackGrams(undefined)).toBeUndefined();
    expect(parsePackGrams('a pinch')).toBeUndefined();
  });
  it('Open Food Facts products carry the pack size and become complete foods', () => {
    const p = parseOffProduct({ code: '123456789012', product_name: 'Skyr', brands: 'Arla', quantity: '450 g', nutriments: { proteins_100g: 11, carbohydrates_100g: 4, fat_100g: 0.2, 'energy-kcal_100g': 63 } })!;
    expect(p.packG).toBe(450);
    const f = foodFromOffProduct(p, 'food-1', 5);
    expect(f).toMatchObject({ id: 'food-1', name: 'Skyr', brand: 'Arla', barcode: '123456789012', source: 'imported', nutritionBasis: 'as-packaged', proteinPer100g: 11 });
  });
});

describe('barcodes & fridge lookups', () => {
  it('UPC-A and EAN-13 with a leading zero are the same product', () => {
    expect(normCode('0012345678905')).toBe(normCode('012345678905'));
    const pantry = [item('p', { barcode: '012345678905' })];
    expect(pantryItemForBarcode(pantry, '0012345678905')?.id).toBe('p');
    expect(pantryItemForBarcode([item('p', { barcode: '1', deletedAt: 9 })], '1')).toBeUndefined();
  });
});

describe('resolveBarcode', () => {
  const product: OffProduct = { code: '3017620422003', name: 'Hazelnut spread', proteinPer100g: 6, carbsPer100g: 57, fatPer100g: 31, caloriesPer100g: 539 };
  const base = (over: Partial<ScanDeps> = {}): ScanDeps => ({ pantry: [], foods: [], lookup: async () => product, lookupEnabled: true, online: true, ...over });
  it('rejects short codes', async () => expect(await resolveBarcode('12', base())).toMatchObject({ kind: 'unidentified', reason: 'invalid' }));
  it('already in the fridge wins (no lookup)', async () => {
    let called = false;
    const out = await resolveBarcode('3017620422003', base({ pantry: [item('p', { barcode: '3017620422003' })], lookup: async () => { called = true; return product; } }));
    expect(out.kind).toBe('already'); expect(called).toBe(false);
  });
  it('uses a food you already have with that barcode before going online', async () => {
    let called = false;
    const out = await resolveBarcode('3017620422003', base({ foods: [food('mine', 5, { barcode: '3017620422003' })], lookup: async () => { called = true; return product; } }));
    expect(out).toMatchObject({ kind: 'known', food: { id: 'mine' } }); expect(called).toBe(false);
  });
  it('looks the product up online', async () => expect(await resolveBarcode('3017620422003', base())).toMatchObject({ kind: 'identified', product: { name: 'Hazelnut spread' } }));
  it('never blocks: offline / disabled / not found all return "unidentified" with a reason', async () => {
    expect(await resolveBarcode('3017620422003', base({ online: false }))).toMatchObject({ kind: 'unidentified', reason: 'offline' });
    expect(await resolveBarcode('3017620422003', base({ lookupEnabled: false }))).toMatchObject({ kind: 'unidentified', reason: 'disabled' });
    expect(await resolveBarcode('3017620422003', base({ lookup: async () => { throw new OffError('not-found', 'No product found for that barcode.'); } }))).toMatchObject({ kind: 'unidentified', reason: 'not-found' });
    expect(await resolveBarcode('3017620422003', base({ lookup: async () => { throw new Error('boom'); } }))).toMatchObject({ kind: 'unidentified', reason: 'error' });
  });
});


// ------------------------------------------------------------------ the week's list
const z = { protein: 0, carbs: 0, fat: 0, calories: 0, fiber: 0 };
const ing = (foodId: string | undefined, name: string, rawWeightG: number) => ({ id: `${name}-${rawWeightG}`, ...(foodId ? { foodId } : {}), name, rawWeightG, per100g: z, contribution: z, nutritionBasis: 'raw' as const });
const recipe = (id: string, name: string, ingredients: Recipe['ingredients']): Recipe => ({ id, name, ingredients, rawTotalWeightG: 1, totals: z, per100Raw: z, portionSizesG: [], createdAt: 1, updatedAt: 1 });
const scanned = (id: string, name: string, brand: string, extra: Partial<Food> = {}): Food => food(id, 10, { name, brand, source: 'imported', category: 'custom', ...extra });
const foods = new Map<string, Food>([
  scanned('bread', 'Pain de mie complet Carrefour', 'Carrefour'),
  scanned('ham', 'Jambon supérieur Auchan', 'Auchan'),
  scanned('cheese', 'Fromage à la truffe Auchan', 'Auchan'),
  scanned('milk', 'Lait demi-écrémé', 'Lactel', { isLiquid: true }),
  food('chicken', 22, { name: 'Chicken breast, raw (skinless)', source: 'builtin' }),
].map(f => [f.id, f]));
const foodOf = (id: string) => foods.get(id);
const sandwich = recipe('s', 'Sandwich', [ing('bread', 'Pain de mie complet Carrefour', 80), ing('ham', 'Jambon supérieur Auchan', 60), ing('cheese', 'Fromage à la truffe Auchan', 30)]);
const line = (id: string, name: string, extra: Partial<PlanLine> = {}): PlanLine => ({ id, week: '2026-11-30', name, createdAt: 1, updatedAt: 1, ...extra });

describe('your sandwich example', () => {
  it('goes on the list as just bread, ham and cheese, with amounts — no brands, no macros', () => {
    expect(recipeItems(sandwich, foodOf).map(i => [i.name, i.amount, i.unit])).toEqual([['Bread', 80, 'g'], ['Ham', 60, 'g'], ['Cheese', 30, 'g']]);
  });
  it('adding it again adds the amounts instead of duplicating lines', () => {
    let list: PlanLine[] = []; let n = 0;
    for (let time = 0; time < 2; time++) {
      for (const spec of recipeItems(sandwich, foodOf)) {
        const l = upsertItem(list, '2026-11-30', spec, 10 + n, () => `l${++n}`);
        list = list.some(x => x.id === l.id) ? list.map(x => (x.id === l.id ? l : x)) : [...list, l];
      }
    }
    expect(list.map(l => [l.name, l.amount, l.from])).toEqual([['Bread', 160, ['Sandwich']], ['Ham', 120, ['Sandwich']], ['Cheese', 60, ['Sandwich']]]);
  });
  it('any brand in the fridge covers it', () => {
    const other = scanned('bread2', 'Pain de mie Lidl', 'Lidl');
    const lookup = (id: string) => (id === 'bread2' ? other : foodOf(id));
    const list = shoppingList([line('1', 'Bread', { amount: 80, unit: 'g' }), line('2', 'Ham', { amount: 60, unit: 'g', createdAt: 2 })], [item('p', { foodId: 'bread2', name: other.name })], lookup);
    expect(list.have.map(r => [r.line.name, r.inFridge])).toEqual([['Bread', 'Pain de mie Lidl']]);
    expect(list.toBuy.map(r => r.line.name)).toEqual(['Ham']);
    expect(list.remaining).toBe(1);
  });
});

describe('week list', () => {
  it('liquids are listed in millilitres, builtin foods by their plain name', () => {
    const r = recipe('m', 'Shake', [ing('milk', 'Lait demi-écrémé', 250), ing('chicken', 'Chicken breast, raw (skinless)', 150)]);
    expect(recipeItems(r, foodOf).map(i => [i.name, i.unit])).toEqual([['Milk', 'ml'], ['Chicken breast', 'g']]);
  });
  it('formats amounts in g / kg / ml / L / pieces', () => {
    expect(fmtAmount(80, 'g')).toBe('80 g');
    expect(fmtAmount(1200, 'g')).toBe('1.2 kg');
    expect(fmtAmount(250, 'ml')).toBe('250 ml');
    expect(fmtAmount(1500, 'ml')).toBe('1.5 L');
    expect(fmtAmount(4, 'pcs')).toBe('4 pcs');
    expect(fmtAmount(1, 'pcs')).toBe('1 pc');
    expect(fmtAmount(undefined, 'g')).toBe('');
  });
  it('different units of the same thing stay separate lines; names match ignoring case, accents and plurals', () => {
    const eggs = line('e', 'Eggs', { amount: 6, unit: 'pcs' });
    expect(upsertItem([eggs], '2026-11-30', { name: 'egg', amount: 4, unit: 'pcs' }, 2, () => 'x')).toMatchObject({ id: 'e', amount: 10 });
    expect(upsertItem([eggs], '2026-11-30', { name: 'Eggs', amount: 100, unit: 'g' }, 2, () => 'x').id).toBe('x');
    expect(upsertItem([line('c', 'Crème', { amount: 100, unit: 'g' })], '2026-11-30', { name: 'creme', amount: 50, unit: 'g' }, 2, () => 'x')).toMatchObject({ id: 'c', amount: 150 });
  });
  it('adding more of a ticked item un-ticks it', () => {
    expect(upsertItem([line('b', 'Bread', { amount: 80, unit: 'g', done: true })], '2026-11-30', { name: 'Bread', amount: 80, unit: 'g' }, 2, () => 'x').done).toBe(false);
  });
  it('ticked items stay in the list (crossed out), even when the fridge now has them', () => {
    const list = shoppingList([line('1', 'Bread', { done: true })], [item('p', { foodId: 'bread', name: 'Pain de mie complet Carrefour' })], foodOf);
    expect(list.toBuy).toHaveLength(1);
    expect(list.have).toHaveLength(0);
    expect(list.remaining).toBe(0);
  });
  it('copies last week without duplicating', () => {
    const lines = [line('a', 'Bread', { amount: 80, unit: 'g' }), line('b', 'Ham', { amount: 60, unit: 'g' }), line('c', 'Ham', { amount: 10, unit: 'g', week: '2026-12-07' })];
    expect(linesToCopy(lines, '2026-11-30', '2026-12-07').map(l => l.id)).toEqual(['a']);
  });
  it('shares only what is still to buy', () => {
    const l = shoppingList([line('1', 'Bread', { amount: 80, unit: 'g' }), line('2', 'Ham', { done: true, createdAt: 2 })], [], foodOf);
    expect(shoppingText(l, 'List')).toBe('List\n\n☐ Bread — 80 g');
  });
  it('converts lines from the old planner (recipe × batches, food × grams)', () => {
    const old = line('o', 'Sandwich', { recipeId: 's', batches: 2 });
    expect(isLegacyLine(old)).toBe(true);
    expect(legacyItems(old, () => sandwich, foodOf).map(i => [i.name, i.amount])).toEqual([['Bread', 160], ['Ham', 120], ['Cheese', 60]]);
    const oldFood = line('f', 'Chicken', { foodId: 'chicken', grams: 500 });
    expect(isLegacyLine(oldFood)).toBe(true);
    expect(legacyItems(oldFood, () => undefined, foodOf)).toMatchObject([{ name: 'Chicken breast', amount: 500, unit: 'g' }]);
    expect(isLegacyLine(line('n', 'Bread', { amount: 80, unit: 'g' }))).toBe(false);
    expect(shoppingList([old], [], foodOf).toBuy).toEqual([]); // not shown until converted
  });
});

describe('shopping names', () => {
  const name = (n: string, brand?: string) => shoppingName({ name: n, brand, source: 'imported' });
  it('reduces branded products to the plain thing', () => {
    expect(name('Bread Carrefour', 'Carrefour')).toBe('Bread');
    expect(name('Ham Auchan')).toBe('Ham');
    expect(name('Cheese truffe Auchan')).toBe('Cheese');
    expect(name('Yaourt nature Danone', 'Danone')).toBe('Yogurt');
    expect(name('Sauce tomate basilic')).toBe('Tomato sauce');
    expect(name('Blanc de poulet doré')).toBe('Chicken breast');
  });
  it('cleans unknown products of brand and size', () => {
    expect(name('Nutella 400 g', 'Ferrero')).toBe('Nutella');
    expect(name('Houmous Classic Auchan 200g', 'Auchan')).toBe('Houmous');
  });
  it('uses your own name first, and categories from Open Food Facts', () => {
    expect(shoppingName({ name: 'Whatever', source: 'imported', genericName: 'Wraps' })).toBe('Wraps');
    expect(genericFromCategories(['en:dairies', 'en:cheeses', 'en:french-cheeses'])).toBe('Cheese');
    expect(genericFromCategories(['en:breads', 'en:sliced-breads'])).toBe('Bread');
    expect(genericFromCategories(['en:unknown'])).toBeUndefined();
    const p = parseOffProduct({ code: '1', product_name: 'Le Moelleux', categories_tags: ['en:breads'], quantity: '500 g', nutriments: { proteins_100g: 8, carbohydrates_100g: 48, fat_100g: 4, 'energy-kcal_100g': 265 } })!;
    expect(foodFromOffProduct(p, 'x', 1)).toMatchObject({ genericName: 'Bread', isLiquid: false });
    const milk = parseOffProduct({ code: '2', product_name: 'Lait', quantity: '1 L', nutriments: { proteins_100g: 3, carbohydrates_100g: 5, fat_100g: 1.5, 'energy-kcal_100g': 46 } })!;
    expect(foodFromOffProduct(milk, 'y', 1).isLiquid).toBe(true);
  });
  it('compares names ignoring case, accents, punctuation and plural s', () => {
    expect(nameKey('Crème fraîche')).toBe(nameKey('creme fraiche'));
    expect(nameKey('Eggs')).toBe(nameKey('egg'));
  });
});

import { chipName } from './foodNames';
describe('chip names', () => {
  it('drops qualifiers in brackets and trims long names', () => {
    expect(chipName('Chicken breast, raw (skinless)')).toBe('Chicken breast, raw');
    expect(chipName('White rice (long-grain), dry')).toBe('White rice, dry');
    expect(chipName('A very long product name that keeps going and going', 20)).toBe('A very long product…');
  });
});
