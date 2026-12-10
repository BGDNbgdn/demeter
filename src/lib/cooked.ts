/**
 * "Cooked": the dishes you have right now. A recipe is on the list from the moment you press Cooked on it
 * until you have eaten all of it (worked out from your log) or mark it finished.
 * Pure functions, no I/O.
 */
import type { MealLogEntry, Recipe } from '../types';
import { fmtNum } from './engine';
import { eatenFromBatch, effectiveRecipe, portionWeightG, recipeTotalWeightG } from './recipes';
import { daysBetween, formatDayLabel } from '../utils/dates';

export interface CookedMeal {
  /** The recipe as saved. */
  recipe: Recipe;
  /** What you actually made (the batch), as logging sees it. */
  eff: Recipe;
  cookedOn: string;
  /** Portions of the batch not logged yet. */
  left: number;
  /** Whole days since you made it. */
  ageDays: number;
}

/** Under a tenth of a portion is rounding, not food. */
const EMPTY = 0.1;

function portionsLeft(eff: Recipe, logs: MealLogEntry[]): number {
  const portionG = portionWeightG(eff);
  if (!(portionG > 0)) return 0;
  const left = (recipeTotalWeightG(eff) - eatenFromBatch(eff, logs)) / portionG;
  return Math.max(0, Math.round(left * 100) / 100);
}

/** Dishes you have now, the oldest first (the one to eat first). */
export function cookedMeals(recipes: Recipe[], logs: MealLogEntry[], today: string): CookedMeal[] {
  const out: CookedMeal[] = [];
  for (const recipe of recipes) {
    if (recipe.deletedAt || !recipe.cookedOn) continue;
    const eff = effectiveRecipe(recipe);
    const left = portionsLeft(eff, logs);
    if (left < EMPTY) continue;
    out.push({ recipe, eff, cookedOn: recipe.cookedOn, left, ageDays: Math.max(0, daysBetween(recipe.cookedOn, today)) });
  }
  return out.sort((a, b) => a.cookedOn.localeCompare(b.cookedOn) || a.recipe.name.localeCompare(b.recipe.name));
}

/** Dishes you made before that are not on the list now, the most recent first — "cook it again" in one tap. */
export function recentlyCooked(recipes: Recipe[], logs: MealLogEntry[], today: string, limit = 8): Recipe[] {
  const now = new Set(cookedMeals(recipes, logs, today).map(m => m.recipe.id));
  return recipes
    .filter(r => !r.deletedAt && r.batch && !now.has(r.id))
    .sort((a, b) => (b.batch?.cookedAt ?? '').localeCompare(a.batch?.cookedAt ?? ''))
    .slice(0, limit);
}

/** The recipe, now on the list (and a fresh batch: what you logged before no longer counts). */
export const justCooked = (r: Recipe, date: string): Recipe => ({ ...r, cookedOn: date, batchStartedAt: r.batch?.cookedAt ?? date });

/** Taken off the list. The batch stays, so logging still uses its numbers. */
export function finishedMeal(r: Recipe): Recipe {
  const { cookedOn: _c, ...rest } = r; void _c;
  return rest;
}

/** "3 portions left", "1 portion left", "half a portion left". */
export function leftLabel(left: number): string {
  const n = Math.round(left * 10) / 10;
  if (n === 0.5) return 'half a portion left';
  return `${fmtNum(n, 1)} portion${n === 1 ? '' : 's'} left`;
}

/** "today", "yesterday", "5 days ago" — how old leftovers are matters more than the date. A real date after two weeks. */
export function cookedAgo(date: string, today: string): string {
  const d = daysBetween(date, today);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return d <= 14 ? `${d} days ago` : formatDayLabel(date, today);
}
