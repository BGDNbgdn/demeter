import { useCallback, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Field, MacroGrid, SectionTitle } from '../../components/ui/misc';
import { NumInput } from '../../components/ui/NumInput';
import { Sheet } from '../../components/ui/Sheet';
import { Chip } from '../../components/ui/WeightInput';
import { useAppStore } from '../../hooks/useAppStore';
import { useUI } from '../../hooks/useUI';
import { estimatedCookedWeight, makeBatch, matchesFor, startCook, type CookLine } from '../../lib/cook';
import { fmtNum } from '../../lib/engine';
import { justCooked } from '../../lib/cooked';
import { pantryItemForFood, placeOf } from '../../lib/kitchen';
import { effectiveRecipe, nutritionForPortions, portionCount, portionWeightG } from '../../lib/recipes';
import type { Recipe } from '../../types';
import { todayStr } from '../../utils/dates';
import { IngredientPicker } from './IngredientPicker';

export function CookSheet() {
  const id = useUI(s => s.cookRecipeId);
  const recipe = useAppStore(s => (id ? s.recipes.find(r => r.id === id) : undefined));
  if (!id || !recipe) return null;
  return <Inner key={recipe.id} recipe={recipe} />;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** "What did you actually use?" — each line is filled from your fridge and pantry; change any of them, then Cooked. */
function Inner({ recipe }: { recipe: Recipe }) {
  const foodMap = useAppStore(s => s.foodMap);
  const pantry = useAppStore(s => s.pantry);
  const { saveRecipe, showToast } = useAppStore.getState();
  const close = () => useUI.setState({ cookRecipeId: null });
  const foodOf = useCallback((fid: string) => foodMap.get(fid), [foodMap]);
  const basePortions = recipe.portions && recipe.portions > 0 ? recipe.portions : portionCount(recipe);

  const [times, setTimes] = useState(1);
  const [lines, setLines] = useState<CookLine[]>(() => startCook(recipe, pantry, foodOf));
  const [cookedG, setCookedG] = useState<number | null>(null);
  const [portions, setPortions] = useState<number | null>(basePortions);
  const [picking, setPicking] = useState<string | null>(null);

  const patchLine = (ingredientId: string, p: Partial<CookLine>) => setLines(ls => ls.map(l => (l.ingredientId === ingredientId ? { ...l, ...p } : l)));
  const changeTimes = (t: number) => {
    setTimes(t);
    setPortions(r1(basePortions * t));
    setLines(ls => ls.map(l => ({ ...l, amountG: r1((recipe.ingredients.find(i => i.id === l.ingredientId)?.rawWeightG ?? 0) * t) })));
  };

  const batch = makeBatch(recipe, lines, { cookedTotalG: cookedG, portions: portions ?? 1, date: todayStr() });
  const cooked = effectiveRecipe({ ...recipe, batch });
  const estimate = estimatedCookedWeight(recipe, batch.rawTotalWeightG);
  const guessed = batch.ingredients.filter(i => i.estimated).length;

  const cook = async (thenLog: boolean) => {
    await saveRecipe(justCooked({ ...recipe, batch }, batch.cookedAt));
    close();
    showToast(`${recipe.name} cooked`, { tone: 'success' });
    if (thenLog) useUI.setState({ logRecipe: { recipeId: recipe.id, portions: 1 } });
  };

  const pickingLine = lines.find(l => l.ingredientId === picking);
  const pickingIngredient = recipe.ingredients.find(i => i.id === picking);
  const nothing = batch.ingredients.length === 0;

  return (
    <>
      <Sheet
        open tall zIndex={66} onClose={close}
        title={<span className="block leading-tight"><span className="block text-[13px] font-medium text-muted">Cook</span>{recipe.name}</span>}
        footer={
          <div className="flex gap-2">
            <Button size="lg" disabled={nothing} onClick={() => void cook(false)}>Cooked</Button>
            <Button variant="primary" size="lg" block disabled={nothing} onClick={() => void cook(true)}>Cooked & log</Button>
          </div>
        }
      >
        <div className="pt-1 pb-2 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] text-muted mr-1">How much</span>
            {[0.5, 1, 2, 3].map(t => <Chip key={t} active={times === t} className="!h-9 !px-3.5 !text-[14px]" onClick={() => changeTimes(t)}>×{t}</Chip>)}
          </div>

          <div data-testid="cook-lines">
            {lines.map(l => {
              const home = l.food ? pantryItemForFood(pantry, l.food.id) : undefined;
              const at = home ? placeOf(home) : null;
              return (
                <div key={l.ingredientId} className="py-3 border-b border-line/60">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0 text-[17px] font-semibold truncate">{l.listName}</div>
                    <NumInput className="w-28" inputClassName="h-11 !text-[16px] text-right" value={l.amountG} onChange={v => patchLine(l.ingredientId, { amountG: v })} suffix="g" placeholder="0" aria-label={`${l.listName} amount used in grams`} />
                  </div>
                  <button type="button" onClick={() => setPicking(l.ingredientId)} className="mt-2 w-full min-h-11 flex items-center gap-2.5 rounded-2xl bg-surface2 px-3 py-2 text-left active:bg-surface3">
                    <Icon name={l.food ? (at === 'pantry' ? 'foods' : at ? 'fridge' : 'check') : 'alert'} size={18} className={l.food ? 'text-ok' : 'text-warn'} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-medium truncate">{l.food ? l.food.name : 'Not at home'}</span>
                      <span className="block text-[12px] text-muted truncate">
                        {l.food ? `${fmtNum(l.food.proteinPer100g, 1)} g protein /100 g${at ? ` · from your ${at}` : ''}` : 'Using the recipe’s estimate'}
                      </span>
                    </span>
                    <span className="text-[13px] font-semibold text-accent shrink-0">{l.food ? 'Change' : 'Pick'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Finished weight" hint={estimate ? 'Empty = estimated' : 'Only if it was cooked'}>
              <NumInput value={cookedG} onChange={setCookedG} suffix="g" placeholder={estimate ? `≈ ${estimate}` : '–'} aria-label="Finished weight in grams" />
            </Field>
            <Field label="Portions">
              <NumInput value={portions} onChange={setPortions} placeholder="1" aria-label="Number of portions" />
            </Field>
          </div>

          <SectionTitle>One portion ({fmtNum(portionWeightG(cooked), 0)} g)</SectionTitle>
          <MacroGrid m={nutritionForPortions(cooked, 1)} />
          {guessed > 0 && <p className="text-[13px] text-muted">{guessed} ingredient{guessed === 1 ? ' is' : 's are'} still an estimate — pick or scan {guessed === 1 ? 'it' : 'them'} for exact numbers.</p>}
          <p className="text-[12px] text-muted">These numbers are saved for what you made. Buying a different brand later won’t change them, and your recipe stays as written.</p>
        </div>
      </Sheet>
      <IngredientPicker
        open={!!pickingLine} onClose={() => setPicking(null)} hint={false}
        title={`Which ${pickingLine?.listName.toLowerCase() ?? 'one'}?`}
        suggest={pickingIngredient ? matchesFor(pickingIngredient, pantry, foodOf) : []}
        onPick={f => { if (picking) patchLine(picking, { food: f }); setPicking(null); }}
      />
    </>
  );
}
