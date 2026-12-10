import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, SectionTitle } from '../../components/ui/misc';
import { Icon } from '../../components/ui/Icon';
import { Sheet } from '../../components/ui/Sheet';
import { useAppStore } from '../../hooks/useAppStore';
import { useUI } from '../../hooks/useUI';
import { cookedAgo, cookedMeals, leftLabel } from '../../lib/cooked';
import { fmtNum } from '../../lib/engine';
import { effectiveRecipe, nutritionForPortions, portionCount } from '../../lib/recipes';
import { normalize } from '../../lib/search';
import type { Recipe } from '../../types';
import { todayStr } from '../../utils/dates';

/** Log a recipe portion: what you have cooked right now first, then every other recipe. */
export function RecipePicker() {
  const open = useUI(s => s.recipePickerOpen);
  const recipes = useAppStore(s => s.recipes);
  const logs = useAppStore(s => s.logs);
  const favs = useAppStore(s => s.settings.favoriteRecipeIds);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const today = todayStr();
  const close = () => { setQ(''); useUI.setState({ recipePickerOpen: false }); };

  const meals = useMemo(() => cookedMeals(recipes, logs, today), [recipes, logs, today]);
  const others = useMemo(() => {
    const have = new Set(meals.map(m => m.recipe.id));
    return recipes.filter(r => !have.has(r.id)).sort((a, b) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)) || b.updatedAt - a.updatedAt);
  }, [recipes, meals, favs]);
  const n = normalize(q.trim());
  const shownMeals = n ? meals.filter(m => normalize(m.recipe.name).includes(n)) : meals;
  const shownOthers = n ? others.filter(r => normalize(r.name).includes(n)) : others;

  const pick = (id: string) => { setQ(''); useUI.setState({ recipePickerOpen: false, logRecipe: { recipeId: id } }); };
  const row = (saved: Recipe, extra: ReactNode) => {
    const r = effectiveRecipe(saved);
    return (
      <button key={r.id} type="button" className="w-full flex items-center gap-3 py-3 text-left border-b border-line/60 active:opacity-60" onClick={() => pick(r.id)}>
        <div className="h-10 w-10 rounded-xl bg-accentsoft text-accent flex items-center justify-center shrink-0"><Icon name="recipes" /></div>
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate">{r.name}</div>
          <div className="text-[13px] text-muted leading-snug">{extra}</div>
        </div>
        <Icon name="chevR" size={18} className="text-muted" />
      </button>
    );
  };

  return (
    <Sheet open={open} onClose={close} tall={recipes.length > 5} title="Recipe portion">
      {recipes.length === 0 ? (
        <EmptyState icon="recipes" title="No recipes yet" body="Build a recipe once — chicken, rice, whatever you meal-prep — then log portions in two taps."
          action={<Button variant="primary" onClick={() => { close(); navigate('/recipes/new'); }}>Create a recipe</Button>} />
      ) : (
        <>
          {recipes.length > 5 && (
            <div className="sticky top-0 -mx-5 px-5 pb-2 pt-1 [background:var(--sheet)] z-10">
              <div className="relative">
                <Icon name="search" size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  value={q} onChange={e => setQ(e.target.value)} type="search" enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  placeholder="Find a recipe…" aria-label="Find a recipe"
                  className="w-full h-12 rounded-2xl bg-surface2 pl-11 pr-4 text-[17px] outline-none border border-line focus:border-accent"
                />
              </div>
            </div>
          )}
          <div className="pb-2" data-testid="recipe-picker">
            {shownMeals.length > 0 && (
              <>
                <SectionTitle>Cooked now</SectionTitle>
                {shownMeals.map(m => row(m.recipe, <>{leftLabel(m.left)} · cooked {cookedAgo(m.cookedOn, today)}<br />{fmtNum(nutritionForPortions(m.eff, 1).protein, 0)} g protein each</>))}
              </>
            )}
            {shownOthers.length > 0 && (
              <>
                {shownMeals.length > 0 && <SectionTitle>{n ? 'Other recipes' : 'Not cooked right now'}</SectionTitle>}
                {shownOthers.map(r => {
                  const eff = effectiveRecipe(r);
                  return row(r, `${fmtNum(portionCount(eff), 2)} portion${portionCount(eff) === 1 ? '' : 's'} · ${fmtNum(nutritionForPortions(eff, 1).protein, 0)} g protein each`);
                })}
              </>
            )}
            {shownMeals.length === 0 && shownOthers.length === 0 && <p className="text-center text-muted py-8">No recipe called “{q.trim()}”.</p>}
          </div>
        </>
      )}
    </Sheet>
  );
}
