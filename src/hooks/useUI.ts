import { create } from 'zustand';
import type { MealType, Place } from '../types';

/** Ephemeral UI state: which sheets/overlays are open. Lets any screen open any sheet. */
interface UIState {
  searchOpen: boolean;
  addMenuOpen: boolean;
  logFood: { foodId: string; meal?: MealType; weightG?: number } | null;
  logRecipe: { recipeId: string; weightG?: number; portions?: number; meal?: MealType } | null;
  editEntryId: string | null;
  foodDetailId: string | null;
  foodForm: { foodId?: string; duplicate?: boolean; name?: string; prefill?: Partial<import('../types').Food>; logAfter?: boolean } | null;
  quickAddOpen: boolean;
  offOpen: boolean;
  recipePickerOpen: boolean;
  introOpen: boolean;
  trashOpen: boolean;
  /** "Scan groceries" sheet (continuous barcode scanning into the fridge / pantry). */
  scanOpen: boolean;
  /** Where scanned groceries go: guessed per product (auto), or always the fridge / the pantry. */
  scanPlace: 'auto' | Place;
  /** Recipe being cooked (picking the products used). */
  cookRecipeId: string | null;
  /** Fridge item detail sheet. */
  pantryItemId: string | null;
  open: (patch: Partial<Omit<UIState, 'open' | 'closeAll'>>) => void;
  closeAll: () => void;
}

const CLOSED = {
  searchOpen: false, addMenuOpen: false, logFood: null, logRecipe: null, editEntryId: null, foodDetailId: null,
  foodForm: null, quickAddOpen: false, offOpen: false, recipePickerOpen: false, introOpen: false, trashOpen: false,
  scanOpen: false, scanPlace: 'auto' as const, pantryItemId: null, cookRecipeId: null,
};

export const useUI = create<UIState>(set => ({
  ...CLOSED,
  open: patch => set(patch),
  closeAll: () => set(CLOSED),
}));
