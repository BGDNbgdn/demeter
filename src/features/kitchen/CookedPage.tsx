import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Card, EmptyState, SectionTitle } from '../../components/ui/misc';
import { SwipeRow } from '../../components/ui/SwipeRow';
import { Chip } from '../../components/ui/WeightInput';
import { useAppStore } from '../../hooks/useAppStore';
import { useUI } from '../../hooks/useUI';
import { cookedAgo, cookedMeals, finishedMeal, leftLabel, recentlyCooked, type CookedMeal } from '../../lib/cooked';
import { fmtNum } from '../../lib/engine';
import { nutritionForPortions } from '../../lib/recipes';
import { todayStr } from '../../utils/dates';
import { cn } from '../../utils/cn';
import { CookPickerSheet } from '../recipes/CookPickerSheet';
import { KitchenShell } from './KitchenShell';

const short = (s: string, n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** Cooked food is best eaten within a few days. */
const STALE_DAYS = 3;

/** Cooked: the dishes you have right now. Log a portion in one tap — no searching through every recipe. */
export function CookedPage() {
  const recipes = useAppStore(s => s.recipes);
  const logs = useAppStore(s => s.logs);
  const saveRecipe = useAppStore(s => s.saveRecipe);
  const showToast = useAppStore(s => s.showToast);
  const [picking, setPicking] = useState(false);
  const today = todayStr();

  const meals = useMemo(() => cookedMeals(recipes, logs, today), [recipes, logs, today]);
  const again = useMemo(() => recentlyCooked(recipes, logs, today), [recipes, logs, today]);
  const oldest = meals[0];

  const finish = async (m: CookedMeal) => {
    const before = m.recipe;
    await saveRecipe(finishedMeal(before));
    showToast(`${short(before.name)} — finished`, { actionLabel: 'Undo', onAction: () => { void saveRecipe(before); } });
  };
  const cookIt = (id: string) => { setPicking(false); useUI.setState({ cookRecipeId: id }); };

  const row = (m: CookedMeal) => {
    const one = nutritionForPortions(m.eff, 1);
    const stale = m.ageDays >= STALE_DAYS;
    return (
      <SwipeRow key={m.recipe.id} radius="" actionLabel="Finished" icon="x" className="border-b border-line/60 last:border-b-0" onAction={() => void finish(m)}>
        <div className="flex items-center">
          <button type="button" className="flex-1 min-w-0 text-left py-3 pl-1 pr-2 active:opacity-60" data-testid="cooked-row"
            aria-label={`Log a portion of ${m.recipe.name}`} onClick={() => useUI.setState({ logRecipe: { recipeId: m.recipe.id, portions: 1 } })}>
            <div className="text-[16px] font-medium leading-snug line-clamp-2">{m.recipe.name}</div>
            <div className="text-[13px] text-muted tabular truncate">{leftLabel(m.left)}</div>
            <div className={cn('text-[12px] tabular', stale ? 'text-warn font-medium' : 'text-muted')}>Cooked {cookedAgo(m.cookedOn, today)}</div>
          </button>
          <div className="text-right shrink-0 pr-1.5" aria-hidden>
            <div className="text-[17px] font-bold text-protein tabular leading-none">{fmtNum(one.protein, 0)}<span className="text-[11px] font-semibold ml-0.5">g</span></div>
            <div className="text-[10px] uppercase tracking-wider text-muted mt-0.5">per portion</div>
          </div>
          <button
            type="button" aria-label={`${m.recipe.name}: finished`}
            className="h-11 w-11 shrink-0 flex items-center justify-center rounded-full text-muted/70 active:bg-surface2 active:text-danger"
            onClick={() => void finish(m)}
          >
            <Icon name="x" size={20} />
          </button>
        </div>
      </SwipeRow>
    );
  };

  return (
    <KitchenShell title="Kitchen" subtitle={meals.length ? `${meals.length} cooked dish${meals.length === 1 ? '' : 'es'}` : 'Cooked'}>
      <div className="space-y-3 pt-2">
        <Button variant="primary" size="lg" block icon="flame" onClick={() => setPicking(true)}>I cooked something</Button>
      </div>

      {meals.length === 0 ? (
        <EmptyState
          icon="recipes" title="Nothing cooked right now"
          body="When you cook a recipe, tap Cooked and it shows up here with its portions left. Logging a portion is then one tap — no searching your recipes."
        />
      ) : (
        <>
          {oldest && oldest.ageDays >= STALE_DAYS && meals.length > 1 && (
            <p className="text-[13px] text-muted px-1 mt-3" data-testid="oldest-cooked">Eat first: <b className="text-ink">{short(oldest.recipe.name, 34)}</b> — cooked {cookedAgo(oldest.cookedOn, today)}.</p>
          )}
          <Card className="!p-2 mt-3" data-testid="cooked-list">{meals.map(row)}</Card>
          <p className="text-[12px] text-muted px-1 mt-2">Tap a dish to log a portion. ✕ or a left swipe when it is gone (portions you log are taken off automatically).</p>
        </>
      )}

      {again.length > 0 && (
        <>
          <SectionTitle>Cook again</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {again.map(r => <Chip key={r.id} onClick={() => cookIt(r.id)} className="inline-flex items-center gap-1.5"><Icon name="flame" size={15} />{short(r.name, 28)}</Chip>)}
          </div>
        </>
      )}

      <CookPickerSheet open={picking} onClose={() => setPicking(false)} onPick={r => cookIt(r.id)} />
    </KitchenShell>
  );
}
