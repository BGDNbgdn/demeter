import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { EmptyState } from '../../components/ui/misc';
import { Sheet } from '../../components/ui/Sheet';
import { useAppStore } from '../../hooks/useAppStore';
import { useNavigate } from 'react-router-dom';
import { cookedMeals } from '../../lib/cooked';
import { normalize } from '../../lib/search';
import { fmtNum } from '../../lib/engine';
import { effectiveRecipe, portionCount } from '../../lib/recipes';
import type { Recipe } from '../../types';
import { dayInSentence, todayStr } from '../../utils/dates';

/** "What did you cook?" — pick one of your recipes, then say what you used. */
export function CookPickerSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (r: Recipe) => void }) {
  const recipes = useAppStore(s => s.recipes);
  const logs = useAppStore(s => s.logs);
  const favs = useAppStore(s => s.settings.favoriteRecipeIds);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const today = todayStr();

  const have = useMemo(() => new Set(cookedMeals(recipes, logs, today).map(m => m.recipe.id)), [recipes, logs, today]);
  const list = useMemo(() => {
    const n = normalize(q.trim());
    return recipes
      .filter(r => !n || normalize(r.name).includes(n))
      // the ones you make often first: favourites, then the most recently cooked, then the newest
      .sort((a, b) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)) || (b.batch?.cookedAt ?? '').localeCompare(a.batch?.cookedAt ?? '') || b.updatedAt - a.updatedAt);
  }, [recipes, q, favs]);

  const close = () => { setQ(''); onClose(); };
  return (
    <Sheet open={open} onClose={close} tall title="What did you cook?">
      {recipes.length === 0 ? (
        <EmptyState icon="recipes" title="No recipes yet" body="Write the recipe once, then it is two taps every time you cook it."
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
          <div className="pb-2">
            {list.length === 0 && <p className="text-center text-muted py-8">No recipe called “{q.trim()}”.</p>}
            {list.map(r => {
              const eff = effectiveRecipe(r);
              return (
                <button key={r.id} type="button" onClick={() => { setQ(''); onPick(r); }}
                  className="w-full flex items-center gap-3 py-3 text-left border-b border-line/60 active:opacity-60">
                  <div className="h-10 w-10 rounded-xl bg-accentsoft text-accent flex items-center justify-center shrink-0"><Icon name="flame" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{r.name}</div>
                    <div className="text-[13px] text-muted truncate">
                      {fmtNum(portionCount(eff), 2)} portion{portionCount(eff) === 1 ? '' : 's'}
                      {have.has(r.id) ? ' · you have some now' : r.batch ? ` · last cooked ${dayInSentence(r.batch.cookedAt)}` : ''}
                    </div>
                  </div>
                  <Icon name="chevR" size={18} className="text-muted" />
                </button>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}
