/**
 * The plain name something goes on a shopping list as: "Pain de mie Carrefour" → "Bread",
 * "Jambon supérieur Auchan" → "Ham", "Chicken breast, raw (skinless)" → "Chicken breast".
 * Brands are deliberately dropped: next time you may buy a different one and scan it again.
 */
import type { Food } from '../types';

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/gi, 'oe').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();

/** Comparison key: accents, case, punctuation and a plural "s" don't matter. */
export const nameKey = (s: string) =>
  plain(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(w => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');

// first match wins, so the more specific phrases come first (French and English product names)
const KEYWORDS: Array<[string, string]> = [
  ['sauce tomate', 'Tomato sauce'], ['tomato sauce', 'Tomato sauce'], ['pesto', 'Pesto'], ['mayonnaise', 'Mayonnaise'], ['mayo', 'Mayonnaise'],
  ['ketchup', 'Ketchup'], ['moutarde', 'Mustard'], ['mustard', 'Mustard'], ['sauce', 'Sauce'], ['jus', 'Juice'], ['juice', 'Juice'], ['whey', 'Whey protein'],
  ['pain de mie', 'Bread'], ['baguette', 'Baguette'], ['tortilla', 'Tortillas'], ['wrap', 'Wraps'], ['pain', 'Bread'], ['bread', 'Bread'],
  ['jambon', 'Ham'], ['ham', 'Ham'], ['bacon', 'Bacon'], ['lardon', 'Bacon'],
  ['blanc de poulet', 'Chicken breast'], ['filet de poulet', 'Chicken breast'], ['filets de poulet', 'Chicken breast'], ['escalope de poulet', 'Chicken breast'], ['chicken breast', 'Chicken breast'], ['poulet', 'Chicken'], ['chicken', 'Chicken'],
  ['dinde', 'Turkey'], ['turkey', 'Turkey'], ['steak hache', 'Ground beef'], ['ground beef', 'Ground beef'], ['boeuf', 'Beef'], ['beef', 'Beef'], ['porc', 'Pork'], ['pork', 'Pork'], ['saucisse', 'Sausages'], ['sausage', 'Sausages'],
  ['saumon', 'Salmon'], ['salmon', 'Salmon'], ['thon', 'Tuna'], ['tuna', 'Tuna'], ['crevette', 'Shrimp'], ['shrimp', 'Shrimp'],
  ['oeuf', 'Eggs'], ['egg', 'Eggs'],
  ['fromage blanc', 'Fromage blanc'], ['cottage', 'Cottage cheese'], ['cream cheese', 'Cream cheese'], ['mozzarella', 'Mozzarella'], ['parmesan', 'Parmesan'], ['feta', 'Feta'],
  ['fromage', 'Cheese'], ['cheese', 'Cheese'], ['emmental', 'Cheese'], ['comte', 'Cheese'], ['cheddar', 'Cheese'], ['gouda', 'Cheese'], ['raclette', 'Cheese'],
  ['skyr', 'Skyr'], ['yaourt', 'Yogurt'], ['yogurt', 'Yogurt'], ['yoghurt', 'Yogurt'], ['yogourt', 'Yogurt'],
  ['lait', 'Milk'], ['milk', 'Milk'],
  ['beurre de cacahuete', 'Peanut butter'], ['peanut butter', 'Peanut butter'], ['beurre', 'Butter'], ['butter', 'Butter'],
  ['creme fraiche', 'Crème fraîche'], ['creme', 'Cream'], ['cream', 'Cream'],
  ['huile d olive', 'Olive oil'], ['olive oil', 'Olive oil'], ['huile', 'Oil'], ['oil', 'Oil'],
  ['pates', 'Pasta'], ['spaghetti', 'Pasta'], ['penne', 'Pasta'], ['pasta', 'Pasta'],
  ['riz', 'Rice'], ['rice', 'Rice'], ['avoine', 'Oats'], ['oats', 'Oats'], ['muesli', 'Muesli'], ['granola', 'Granola'], ['cereales', 'Cereal'], ['cereal', 'Cereal'],
  ['farine', 'Flour'], ['flour', 'Flour'], ['sucre', 'Sugar'], ['sugar', 'Sugar'], ['miel', 'Honey'], ['honey', 'Honey'],
  ['pomme de terre', 'Potatoes'], ['pommes de terre', 'Potatoes'], ['potato', 'Potatoes'], ['tomate', 'Tomatoes'], ['tomato', 'Tomatoes'],
  ['banane', 'Bananas'], ['banana', 'Bananas'], ['pomme', 'Apples'], ['apple', 'Apples'], ['salade', 'Salad'], ['concombre', 'Cucumber'], ['oignon', 'Onions'], ['onion', 'Onions'], ['carotte', 'Carrots'], ['carrot', 'Carrots'],
];

// Open Food Facts categories are language independent — the most reliable source when a product is scanned
const CATEGORIES: Array<[RegExp, string]> = [
  [/^en:(sandwich-)?breads$|^en:sliced-breads$/, 'Bread'], [/^en:baguettes$/, 'Baguette'], [/^en:(white-|cooked-)?hams$/, 'Ham'],
  [/^en:mozzarella/, 'Mozzarella'], [/^en:parmigiano|^en:parmesan/, 'Parmesan'], [/^en:feta/, 'Feta'], [/^en:fromage-blancs?$/, 'Fromage blanc'], [/^en:cheeses$/, 'Cheese'],
  [/^en:skyrs?$/, 'Skyr'], [/^en:yogurts$/, 'Yogurt'], [/^en:milks$/, 'Milk'], [/^en:(chicken-)?eggs$/, 'Eggs'],
  [/^en:chicken-breasts$/, 'Chicken breast'], [/^en:chickens$/, 'Chicken'], [/^en:salmons$/, 'Salmon'], [/^en:tunas$/, 'Tuna'],
  [/^en:peanut-butters$/, 'Peanut butter'], [/^en:butters$/, 'Butter'], [/^en:olive-oils$/, 'Olive oil'], [/^en:vegetable-oils$/, 'Oil'],
  [/^en:pastas$/, 'Pasta'], [/^en:rices$/, 'Rice'], [/^en:(rolled-oats|oat-flakes)$/, 'Oats'], [/^en:mueslis$/, 'Muesli'], [/^en:flours$/, 'Flour'], [/^en:sugars$/, 'Sugar'], [/^en:honeys$/, 'Honey'],
  [/^en:mayonnaises$/, 'Mayonnaise'], [/^en:ketchup$/, 'Ketchup'], [/^en:mustards$/, 'Mustard'], [/^en:tomato-sauces$/, 'Tomato sauce'], [/^en:fruit-juices$/, 'Juice'],
];

export function genericFromCategories(tags: readonly string[] | undefined): string | undefined {
  if (!tags?.length) return undefined;
  for (const [re, label] of CATEGORIES) if (tags.some(t => re.test(t))) return label;
  return undefined;
}

export function genericFromKeywords(name: string): string | undefined {
  const n = ` ${plain(name).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  for (const [word, label] of KEYWORDS) if (n.includes(` ${word} `) || n.includes(` ${word}s `)) return label;
  return undefined;
}

const STORES = /\b(carrefour|auchan|leclerc|lidl|aldi|monoprix|casino|intermarche|intermarché|franprix|picard|tesco|u bio|bio|selection|sélection|classic|discount)\b/gi;
const SIZES = /\b\d+([.,]\d+)?\s?(kg|g|ml|cl|dl|l)\b|\bx\s?\d+\b|\b\d+\s?x\b|\d+([.,]\d+)?\s?%/gi;

// built-in staples whose database name is more specific than what you'd write on a list (deliberately short and strict)
const BUILTIN_PLAIN: Array<[RegExp, string]> = [
  [/^(white|whole-wheat|rye|multigrain|french|sourdough|protein) bread\b/i, 'Bread'],
  [/^(turkey )?ham\b/i, 'Ham'],
  [/^(cheddar|swiss|gouda) cheese\b/i, 'Cheese'],
  [/^(white|brown|basmati|jasmine|parboiled) rice\b/i, 'Rice'],
  [/^rolled oats\b/i, 'Oats'],
  [/^(greek |high-protein )?yogurt\b/i, 'Yogurt'],
  [/^(pasta|whole-wheat pasta)\b/i, 'Pasta'],
  [/^(whole|semi-skimmed|low-fat|skimmed|lactose-free) milk\b/i, 'Milk'],
  [/^egg, whole\b/i, 'Eggs'],
  [/^(flour|whole-wheat) tortilla\b/i, 'Tortillas'],
];

/** "Chicken breast, raw (skinless)" → "Chicken breast". */
const tidy = (name: string) => name.replace(/\s*\([^)]*\)/g, '').split(',')[0].trim() || name.trim();

function cleanProduct(name: string, brand?: string): string {
  let s = name;
  if (brand) s = s.replace(new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
  s = tidy(s.replace(STORES, ' ').replace(SIZES, ' ')).replace(/\s+/g, ' ').trim();
  const short = s.split(' ').slice(0, 3).join(' ');
  return short ? short[0].toUpperCase() + short.slice(1) : tidy(name);
}

export function shoppingName(food: Pick<Food, 'name' | 'brand' | 'source' | 'genericName'> | undefined, fallback = ''): string {
  if (food?.genericName?.trim()) return food.genericName.trim();
  const name = (food?.name ?? fallback).trim();
  if (!name) return fallback;
  if (!food || food.source === 'builtin') return BUILTIN_PLAIN.find(([re]) => re.test(name))?.[1] ?? tidy(name);
  return genericFromKeywords(name) ?? cleanProduct(name, food.brand);
}

/** The plain name of a recipe line: yours if you set one, otherwise guessed from its food. */
export function lineName(
  ing: { listName?: string; foodId?: string; name: string },
  foodOf: (id: string) => Pick<Food, 'name' | 'brand' | 'source' | 'genericName'> | undefined,
): string {
  return ing.listName?.trim() || shoppingName(ing.foodId ? foodOf(ing.foodId) : undefined, ing.name);
}
