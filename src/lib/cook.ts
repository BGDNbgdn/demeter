/**
 * Cooking a recipe: for each line, which product did you actually use?
 * The recipe says "Ham, 60 g"; your fridge and pantry say which ham. The result (a batch) freezes those products' numbers,
 * so buying something else later never changes food you already made.
 */
import type { Food, PantryItem, Recipe, RecipeBatch, RecipeIngredient } from '../types';
import { calculateRecipe, foodPer100, nutritionForWeight } from './engine';
import { boughtDate } from './kitchen';
import { lineName, nameKey, shoppingName } from './shoppingName';

type FoodOf = (id: string) => Food | undefined;

/** Foods at home (fridge or pantry) that can be this line, the most recently bought first. */
export function matchesFor(ing: Pick<RecipeIngredient, 'listName' | 'foodId' | 'name'>, pantry: PantryItem[], foodOf: FoodOf): Food[] {
  const key = nameKey(lineName(ing, foodOf));
  const newest = pantry
    .filter(i => !i.deletedAt && i.foodId)
    .sort((a, b) => boughtDate(b).localeCompare(boughtDate(a)) || b.createdAt - a.createdAt);
  const out: Food[] = [];
  for (const item of newest) {
    const food = foodOf(item.foodId as string);
    if (!food || out.some(f => f.id === food.id)) continue;
    if (food.id === ing.foodId || nameKey(shoppingName(food, item.name)) === key) out.push(food);
  }
  return out;
}

export interface CookLine {
  ingredientId: string;
  listName: string;
  amountG: number | null;
  /** The product used. null = none picked: the recipe's own numbers are used as an estimate. */
  food: Food | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The cooking screen's starting point: amounts from the recipe, products from your fridge and pantry. */
export function startCook(recipe: Pick<Recipe, 'ingredients'>, pantry: PantryItem[], foodOf: FoodOf, times = 1): CookLine[] {
  return recipe.ingredients.map(ing => ({
    ingredientId: ing.id,
    listName: lineName(ing, foodOf),
    amountG: r1(ing.rawWeightG * times),
    food: matchesFor(ing, pantry, foodOf)[0] ?? null,
  }));
}

/** If the recipe has a typical cooked weight, scale it to what goes in this time. */
export function estimatedCookedWeight(recipe: Pick<Recipe, 'cookedTotalWeightG' | 'rawTotalWeightG'>, rawTotalG: number): number | null {
  if (!recipe.cookedTotalWeightG || !(recipe.rawTotalWeightG > 0) || !(rawTotalG > 0)) return null;
  return Math.round(recipe.cookedTotalWeightG * (rawTotalG / recipe.rawTotalWeightG));
}

export function makeBatch(
  recipe: Pick<Recipe, 'ingredients' | 'cookedTotalWeightG' | 'rawTotalWeightG'>,
  lines: CookLine[],
  opts: { cookedTotalG: number | null; portions: number; date: string },
): RecipeBatch {
  const ingredients: RecipeIngredient[] = [];
  for (const line of lines) {
    const tpl = recipe.ingredients.find(i => i.id === line.ingredientId);
    const grams = line.amountG ?? 0;
    if (!tpl || !(grams > 0)) continue; // left out this time
    const per100g = line.food ? foodPer100(line.food) : tpl.per100g;
    const foodId = line.food?.id ?? tpl.foodId;
    ingredients.push({
      id: tpl.id, ...(foodId ? { foodId } : {}), name: line.food?.name ?? tpl.name, listName: line.listName,
      per100g, nutritionBasis: line.food?.nutritionBasis ?? tpl.nutritionBasis,
      rawWeightG: grams, contribution: nutritionForWeight(per100g, grams),
      ...(line.food ? {} : { estimated: true }),
    });
  }
  const rawTotal = ingredients.reduce((s, i) => s + i.rawWeightG, 0);
  const cooked = opts.cookedTotalG && opts.cookedTotalG > 0 ? opts.cookedTotalG : estimatedCookedWeight(recipe, rawTotal);
  const calc = calculateRecipe({ ingredients: ingredients.map(i => ({ id: i.id, name: i.name, per100g: i.per100g, rawWeightG: i.rawWeightG })), cookedTotalWeightG: cooked });
  return {
    cookedAt: opts.date, ingredients, rawTotalWeightG: calc.rawTotalWeightG,
    ...(calc.cookedTotalWeightG ? { cookedTotalWeightG: calc.cookedTotalWeightG } : {}),
    totals: calc.totals, per100Raw: calc.per100Raw,
    ...(calc.per100Cooked ? { per100Cooked: calc.per100Cooked } : {}),
    portions: opts.portions > 0 ? opts.portions : 1,
  };
}
