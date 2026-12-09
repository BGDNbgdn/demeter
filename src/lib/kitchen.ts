/**
 * "My fridge", "my pantry", the weekly list and the shopping list. Pure functions, no I/O.
 *
 * The week's list is plain items with quantities ("Bread · 160 g"). The shopping list is that list, with what
 * is already in the fridge set aside. Matching is by plain name, so any brand counts.
 */
import type { Food, FoodCategory, PantryItem, PlanLine, Place, Recipe, Unit } from '../types';
import { lineName, nameKey, shoppingName } from './shoppingName';
import { daysBetween, startOfWeek, toDateStr, formatShort } from '../utils/dates';

export const normName = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** Barcodes: UPC-A (12) and EAN-13 (13, leading 0) are the same product. */
export const normCode = (c: string) => c.replace(/\D/g, '').replace(/^0+/, '');

export const weekStart = (date: string) => startOfWeek(date);

// ------------------------------------------------------------------ fridge
export const liveItems = (items: PantryItem[]) => items.filter(i => !i.deletedAt);

/** Where an item is kept. Anything saved before the pantry existed is in the fridge. */
export const placeOf = (item: Pick<PantryItem, 'place'>): Place => item.place ?? 'fridge';
export const PLACE_LABEL: Record<Place, string> = { fridge: 'Fridge', pantry: 'Pantry' };

/** The item for this food — in `place` only, or anywhere at home when no place is given. */
export function pantryItemForFood(pantry: PantryItem[], foodId: string, place?: Place): PantryItem | undefined {
  return pantry.find(i => !i.deletedAt && i.foodId === foodId && (!place || placeOf(i) === place));
}
export function pantryItemForBarcode(pantry: PantryItem[], code: string): PantryItem | undefined {
  const c = normCode(code);
  return c ? pantry.find(i => !i.deletedAt && i.barcode && normCode(i.barcode) === c) : undefined;
}

// ------------------------------------------------------------------ where things are kept
const keySet = (names: string[]) => new Set(names.map(nameKey));
/** Plain names (see shoppingName) of things that live in a cupboard. Singular and plural, because the match is exact. */
const PANTRY_NAMES = keySet([
  'Bread', 'Baguette', 'Tortillas', 'Tortilla', 'Wraps', 'Pasta', 'Rice', 'Oats', 'Muesli', 'Granola', 'Cereal', 'Flour', 'Sugar', 'Honey', 'Oil', 'Olive oil',
  'Peanut butter', 'Potatoes', 'Potato', 'Onions', 'Onion', 'Garlic', 'Bananas', 'Banana', 'Tomato sauce', 'Ketchup', 'Mustard', 'Whey protein', 'Juice',
]);
// words in a scanned product's name (French and English) that mean dry or canned goods
const PANTRY_WORDS = /\b(lentil|lentille|bean|haricot|chickpea|pois chiche|conserve|canned|biscuit|cookie|chocolat|chocolate|confiture|jam|soupe|soup|noodle|nouille|couscous|semoule|quinoa|farine|sucre|huile|vinaigre|vinegar|cafe|coffee|chip|cracker|noix|nut|amande|almond|cereal|cereale|riz|rice|pain|bread|baguette|tortilla|avoine|oat|muesli|granola|miel|honey|creatine|tartiner|nutella|cacao|cocoa|syrup|sirop|spaghetti|penne|fusilli|tagliatelle|macaroni|lasagne)\b/;
const PANTRY_CATEGORIES: FoodCategory[] = ['carb', 'fat', 'snack', 'supplement', 'beverage'];
// inside a pantry-ish category, but kept cold
const COLD_NAMES = /^(butter|margarine|low-fat spread|lard)\b|\b(ice cream|frozen|sorbet|pudding|cake|pie)\b/i;

/** Where a food most likely lives, so scanning rice puts it in the pantry without you asking. Always correctable. */
export function defaultPlace(food: Pick<Food, 'name' | 'brand' | 'source' | 'genericName' | 'category'> | undefined): Place {
  if (!food) return 'fridge';
  if (PANTRY_NAMES.has(nameKey(shoppingName(food)))) return 'pantry';
  if (food.source !== 'builtin' && PANTRY_WORDS.test(nameKey(food.name))) return 'pantry';
  if (PANTRY_CATEGORIES.includes(food.category) && !COLD_NAMES.test(food.name)) return 'pantry';
  return 'fridge';
}

const STARTERS = ['Rice', 'Pasta', 'Oats', 'Bread', 'Flour', 'Olive oil', 'Peanut butter', 'Honey', 'Sugar', 'Potato'];

/** A few common staples to tap on an empty pantry: the dry version of each (nobody keeps cooked rice in a cupboard). */
export function starterFoods(foods: Food[], place: Place): Food[] {
  if (place !== 'pantry') return [];
  const out: Food[] = [];
  for (const wanted of STARTERS) {
    const f = foods.find(x => !x.deletedAt && x.source === 'builtin' && nameKey(shoppingName(x)) === nameKey(wanted) && !/cooked|boiled|baked|fried|mashed|fries|hash|salad/i.test(x.name));
    if (f && !out.includes(f)) out.push(f);
  }
  return out;
}

export const CATEGORY_ORDER: FoodCategory[] = ['protein', 'dairy', 'vegetable', 'fruit', 'carb', 'fat', 'sauce', 'beverage', 'supplement', 'snack', 'other', 'custom'];

// ------------------------------------------------------------------ the week's list
export interface ItemSpec { name: string; amount?: number; unit?: Unit; foodId?: string; from?: string[] }

const round = (n: number) => Math.round(n * 10) / 10;
const sameUnit = (a: Unit | undefined, b: Unit | undefined) => !a || !b || a === b;
const sameItem = (line: Pick<PlanLine, 'name' | 'unit'>, spec: Pick<ItemSpec, 'name' | 'unit'>) => nameKey(line.name) === nameKey(spec.name) && sameUnit(line.unit, spec.unit);
const union = (a: string[] | undefined, b: string[] | undefined) => { const u = [...new Set([...(a ?? []), ...(b ?? [])])]; return u.length ? u : undefined; };

/** "80 g", "1.2 kg", "250 ml", "1.5 L", "4 pcs". */
export function fmtAmount(amount: number | undefined, unit: Unit | undefined): string {
  if (amount == null) return '';
  if (unit === 'pcs') return `${round(amount)} ${round(amount) === 1 ? 'pc' : 'pcs'}`;
  if (amount >= 1000) return `${Math.round(amount / 10) / 100} ${unit === 'ml' ? 'L' : 'kg'}`;
  return `${round(amount)} ${unit ?? 'g'}`;
}

/** Add something to a week: the same thing already on the list just gets more of it. */
export function upsertItem(lines: PlanLine[], week: string, spec: ItemSpec, now: number, newId: () => string): PlanLine {
  const same = lines.find(l => !l.deletedAt && l.week === week && sameItem(l, spec));
  if (same) {
    const amount = same.amount != null || spec.amount != null ? round((same.amount ?? 0) + (spec.amount ?? 0)) : undefined;
    const from = union(same.from, spec.from);
    return {
      ...same, ...(amount != null ? { amount, unit: same.unit ?? spec.unit ?? 'g' } : {}), ...(from ? { from } : {}),
      foodId: same.foodId ?? spec.foodId, done: false, updatedAt: now,
    };
  }
  return {
    id: newId(), week, name: spec.name.trim(), ...(spec.amount != null ? { amount: round(spec.amount), unit: spec.unit ?? 'g' } : {}),
    ...(spec.from?.length ? { from: spec.from } : {}), ...(spec.foodId ? { foodId: spec.foodId } : {}), createdAt: now, updatedAt: now,
  };
}

/** What a recipe needs, as plain items: raw weights, brands dropped, equal names added together. */
export function recipeItems(recipe: Pick<Recipe, 'name' | 'ingredients'>, foodOf: (id: string) => Food | undefined, times = 1): ItemSpec[] {
  const out: ItemSpec[] = [];
  for (const ing of recipe.ingredients) {
    const food = ing.foodId ? foodOf(ing.foodId) : undefined;
    const spec: ItemSpec = { name: lineName(ing, foodOf), amount: ing.rawWeightG * times, unit: food?.isLiquid ? 'ml' : 'g', ...(ing.foodId ? { foodId: ing.foodId } : {}), from: [recipe.name] };
    const same = out.find(x => sameItem(x as PlanLine, spec));
    if (same) same.amount = (same.amount ?? 0) + (spec.amount ?? 0); else out.push(spec);
  }
  return out;
}

/** A line from the earlier planner (a recipe × batches, or a food × grams). */
export const isLegacyLine = (l: PlanLine) => !!l.recipeId || (l.grams != null && l.amount == null);

export function legacyItems(line: PlanLine, recipeOf: (id: string) => Recipe | undefined, foodOf: (id: string) => Food | undefined): ItemSpec[] {
  if (line.recipeId) {
    const r = recipeOf(line.recipeId);
    return r ? recipeItems(r, foodOf, line.batches ?? 1) : [{ name: line.name }];
  }
  const food = line.foodId ? foodOf(line.foodId) : undefined;
  return [{ name: shoppingName(food, line.name), amount: line.grams, unit: food?.isLiquid ? 'ml' : 'g', ...(line.foodId ? { foodId: line.foodId } : {}) }];
}

/** Items of `from` that are not already in `to` (so "copy last week" can be tapped twice safely). */
export function linesToCopy(lines: PlanLine[], from: string, to: string): PlanLine[] {
  const live = lines.filter(l => !l.deletedAt && !isLegacyLine(l));
  return live.filter(l => l.week === from && !live.some(x => x.week === to && sameItem(x, l)));
}

// ------------------------------------------------------------------ shopping
export interface ShopRow { line: PlanLine; /** Name of what you have at home that covers it. */ inFridge?: string; /** Where that is. */ inPlace?: Place }

export interface ShoppingList {
  /** To get, in list order. Ticked items stay here (crossed out) so nothing jumps around. */
  toBuy: ShopRow[];
  /** Already in the fridge. */
  have: ShopRow[];
  /** How many are still to be ticked. */
  remaining: number;
}

export function shoppingList(lines: PlanLine[], pantry: PantryItem[], foodOf: (id: string) => Food | undefined): ShoppingList {
  const fridge = new Map<string, { name: string; place: Place }>();
  for (const i of pantry) {
    if (i.deletedAt) continue;
    const key = nameKey(shoppingName(i.foodId ? foodOf(i.foodId) : undefined, i.name));
    if (!fridge.has(key)) fridge.set(key, { name: i.name, place: placeOf(i) });
  }
  const rows: ShopRow[] = lines
    .filter(l => !l.deletedAt && !isLegacyLine(l))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(line => { const at = fridge.get(nameKey(line.name)); return { line, ...(at ? { inFridge: at.name, inPlace: at.place } : {}) }; });
  const toBuy = rows.filter(r => !r.inFridge || r.line.done);
  return { toBuy, have: rows.filter(r => r.inFridge && !r.line.done), remaining: toBuy.filter(r => !r.line.done).length };
}

/** Plain-text list for sharing / pasting into Notes. */
export function shoppingText(list: ShoppingList, title: string): string {
  const lines = [title, ''];
  for (const { line } of list.toBuy) if (!line.done) lines.push(`☐ ${line.name}${line.amount != null ? ` — ${fmtAmount(line.amount, line.unit)}` : ''}`);
  if (list.remaining === 0) lines.push('Nothing left to buy.');
  return lines.join('\n');
}

// ------------------------------------------------------------------ when was it bought?
/** Day the item was bought (items from before this existed fall back to the day they were added). */
export function boughtDate(item: Pick<PantryItem, 'boughtAt' | 'createdAt'>): string {
  return item.boughtAt ?? toDateStr(new Date(item.createdAt));
}

/** Whole days since it was bought (0 = today). Never negative. */
export function ageInDays(item: Pick<PantryItem, 'boughtAt' | 'createdAt'>, today: string): number {
  return Math.max(0, daysBetween(boughtDate(item), today));
}

/** "Bought today", "Bought yesterday", "Bought 5 days ago", and a date once it is more than a month. */
export function boughtLabel(item: Pick<PantryItem, 'boughtAt' | 'createdAt'>, today: string): string {
  const d = ageInDays(item, today);
  if (d === 0) return 'Bought today';
  if (d === 1) return 'Bought yesterday';
  if (d <= 30) return `Bought ${d} days ago`;
  return `Bought ${formatShort(boughtDate(item))}`;
}

/** Oldest first (the thing to use up first), then by name. */
export function byOldest(a: PantryItem, b: PantryItem): number {
  return boughtDate(a).localeCompare(boughtDate(b)) || a.name.localeCompare(b.name);
}

