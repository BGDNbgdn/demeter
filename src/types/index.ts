// Core data model for Demeter. Everything here is persisted locally in IndexedDB.

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export type FoodCategory =
  | 'protein' | 'carb' | 'fat' | 'vegetable' | 'fruit' | 'dairy'
  | 'sauce' | 'beverage' | 'supplement' | 'snack' | 'other' | 'custom';
export const FOOD_CATEGORIES: FoodCategory[] = [
  'protein', 'carb', 'fat', 'vegetable', 'fruit', 'dairy', 'sauce', 'beverage', 'supplement', 'snack', 'other', 'custom',
];

/** What the per-100 g numbers describe. */
export type NutritionBasis = 'raw' | 'cooked' | 'as-packaged';
export type FoodSource = 'builtin' | 'custom' | 'imported';

/** Nutrition amounts (grams, kcal). Used both per-100 g and as absolute totals. */
export interface Macros {
  protein: number;
  carbs: number;
  fat: number;
  calories: number;
  fiber: number;
}

export interface Serving {
  label: string;
  grams: number;
}

export interface Food {
  id: string;
  name: string;
  brand?: string;
  category: FoodCategory;
  servingDescription?: string;
  servings?: Serving[];
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  caloriesPer100g: number;
  fiberPer100g?: number;
  isLiquid: boolean;
  /** Typical cooked weight as a % of raw weight (e.g. chicken ≈ 75, white rice ≈ 280). */
  defaultCookedWeightRetentionPercent?: number;
  nutritionBasis: NutritionBasis;
  source: FoodSource;
  aliases?: string[];
  note?: string;
  usdaId?: number;
  barcode?: string;
  /** What it is called on a shopping list ("Bread" for any brand of bread). Guessed when empty. */
  genericName?: string;
  createdAt: number;
  updatedAt: number;
  /** Soft delete: set when the food is moved to "Recently deleted". */
  deletedAt?: number;
}

export interface RecipeIngredient {
  id: string;
  /** Present when picked from the food database; may refer to a builtin or custom food. */
  foodId?: string;
  name: string;
  /** Snapshot of the nutrition per 100 g (raw / as-packaged) at the time it was added. */
  per100g: Macros;
  nutritionBasis: NutritionBasis;
  rawWeightG: number;
  /** Optional: weight of just this ingredient after cooking. */
  cookedWeightG?: number;
  /** Calculated: rawWeightG × per100g / 100 */
  contribution: Macros;
  defaultRetentionPercent?: number;
  /** The plain thing it is ("Bread"), used for the shopping list and to find your product. Guessed when empty. */
  listName?: string;
  /** Cooked batches only: no product was chosen, so these are the recipe's estimated values. */
  estimated?: boolean;
}

/**
 * What you actually made: the products picked at cooking time and their exact numbers.
 * The recipe stays as written; logging uses the batch until you cook again.
 */
export interface RecipeBatch {
  /** YYYY-MM-DD */
  cookedAt: string;
  ingredients: RecipeIngredient[];
  rawTotalWeightG: number;
  cookedTotalWeightG?: number;
  totals: Macros;
  per100Raw: Macros;
  per100Cooked?: Macros;
  portions: number;
}

export interface Recipe {
  id: string;
  name: string;
  notes?: string;
  ingredients: RecipeIngredient[];
  rawTotalWeightG: number;
  /** Entered after cooking (weight of the whole finished dish). */
  cookedTotalWeightG?: number;
  /** Calculated nutrition for the entire recipe (identical before & after cooking). */
  totals: Macros;
  per100Raw: Macros;
  per100Cooked?: Macros;
  /** Saved portion sizes in grams of cooked dish (the first one is "a portion"). Kept in sync with `portions`. */
  portionSizesG: number[];
  /** How many portions the whole dish makes. Logging "2 portions" of a 4-portion recipe logs half of it. */
  portions?: number;
  /** The last time you cooked it, with the products you used. */
  batch?: RecipeBatch;
  /** Portions logged on/after this date count as eaten from the current batch (YYYY-MM-DD). */
  batchStartedAt?: string;
  /** The day you made it, while you still have some (YYYY-MM-DD). Missing = not on the Cooked list. */
  cookedOn?: string;
  isFavorite?: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/** Where something is kept at home. Rice, pasta and bread live in the pantry, not the fridge. */
export type Place = 'fridge' | 'pantry';

/**
 * Something that is at home right now: in the fridge (or freezer) or in the pantry (cupboard).
 * Taking it out ("ran out") is a soft delete, so it syncs and can be put back with one tap.
 */
export interface PantryItem {
  id: string;
  /** Missing = the fridge (everything saved before the pantry existed). */
  place?: Place;
  /** Food in the database (built-in or custom). Missing while a scanned barcode is still unidentified. */
  foodId?: string;
  name: string;
  brand?: string;
  barcode?: string;
  /** Optional: grams left. Unknown = "I have it". */
  amountG?: number;
  /** Size of one pack in grams, when known (from the label or the lookup). */
  packG?: number;
  /** Day it was bought / put in the fridge, YYYY-MM-DD. Older items fall back to the day they were added. */
  boughtAt?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/** What a food costs. One record per food (`id` = `foodId`). */
export interface FoodPrice {
  id: string;
  foodId: string;
  /** Price of one pack in the user's currency… */
  packPrice: number;
  /** …and what is in that pack, in grams (liquids: 1 ml = 1 g). */
  packG: number;
  updatedAt: number;
  deletedAt?: number;
}

export type Unit = 'g' | 'ml' | 'pcs';

/**
 * One item on a week's list: a plain name and how much ("Bread · 160 g"). Brands and macros are deliberately
 * left out — you may buy a different one, and you scan it when you do.
 */
export interface PlanLine {
  id: string;
  /** Monday of the planned week, YYYY-MM-DD. */
  week: string;
  name: string;
  /** In grams, millilitres or pieces (see `unit`). Missing = no quantity. */
  amount?: number;
  unit?: Unit;
  /** Recipes it came from. */
  from?: string[];
  /** A product behind it, so renaming the item can teach the app that product's shopping name. */
  foodId?: string;
  /** Ticked off while shopping. */
  done?: boolean;
  /** Older plans (recipe × batches, or food × grams); converted to items when the app opens. */
  recipeId?: string;
  batches?: number;
  grams?: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface MealLogEntry {
  id: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  mealType: MealType;
  foodId?: string;
  recipeId?: string;
  /** Snapshot so history survives later edits / deletions. */
  name: string;
  consumedWeightG: number;
  /** Set when the entry was logged as a number of recipe portions. */
  portions?: number;
  protein: number;
  carbs: number;
  fat: number;
  calories: number;
  fiber: number;
  notes?: string;
  /** Present when the entry came from the raw→cooked converter. */
  cooking?: { rawWeightG: number; cookedWeightG: number; estimated?: boolean };
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface DailyTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  /** Last edit time — used to merge targets between devices. */
  updatedAt?: number;
}

export type ThemePref = 'dark' | 'light' | 'system';

export interface AppSettings {
  units: 'g';
  theme: ThemePref;
  favoriteFoodIds: string[];
  favoriteRecipeIds: string[];
  introSeen: boolean;
  onlineLookupEnabled: boolean;
  backupReminderDays: number; // 0 = off
  /** Currency symbol for prices (this device only). Defaults to €. */
  currency?: string;
  lastExportAt?: number;
  /** Last time favorites changed — used to merge favorites between devices. */
  favoritesUpdatedAt?: number;
  createdAt: number;
}

/** How often each food was logged — powers "recent" and "frequent" lists. */
export interface FoodUsage {
  /** food id or `recipe:<id>` */
  key: string;
  count: number;
  lastUsedAt: number;
  lastWeightG: number;
  lastMealType?: MealType;
}

export const BACKUP_SCHEMA_VERSION = 3;

export interface BackupFile {
  app: 'Demeter';
  schemaVersion: number;
  exportedAt: string;
  counts: Record<string, number>;
  data: {
    foods: Food[];
    recipes: Recipe[];
    logs: MealLogEntry[];
    targets: DailyTargets;
    settings: AppSettings;
    usage: FoodUsage[];
    /** Added in schema 3 (older backups simply don't have them). */
    pantry?: PantryItem[];
    prices?: FoodPrice[];
    plan?: PlanLine[];
  };
}

/** Everything stored locally (including soft-deleted records). */
export interface AllData {
  foods: Food[];
  recipes: Recipe[];
  logs: MealLogEntry[];
  usage: FoodUsage[];
  settings: AppSettings;
  targets: DailyTargets;
  pantry: PantryItem[];
  prices: FoodPrice[];
  plan: PlanLine[];
}

/** One-slot "restore point" taken automatically before import / erase / restore. */
export interface Snapshot {
  id: 'restore-point';
  createdAt: number;
  reason: 'import' | 'erase' | 'restore';
  data: AllData;
}

export type SyncErrorKind = 'auth' | 'network' | 'private' | 'other';

/** GitHub sync configuration + bookkeeping. Stored in IndexedDB only — never exported in backups. */
export interface SyncConfig {
  token: string;
  /** "owner/name" of the PRIVATE data repository. */
  repo: string;
  branch: string;
  connectedAt: number;
  lastSyncAt?: number;
  lastError?: { kind: SyncErrorKind; message: string; at: number };
  /** Per remote file: blob sha and hash of the local content at the last successful sync. */
  files: Record<string, { sha: string; hash: string }>;
  /** After import / restore: make the cloud copy match this device instead of merging. */
  authoritative?: boolean;
}
