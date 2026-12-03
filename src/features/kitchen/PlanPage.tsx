import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Card, EmptyState, Field, SectionTitle, Segmented, TextInput } from '../../components/ui/misc';
import { NumInput } from '../../components/ui/NumInput';
import { Sheet } from '../../components/ui/Sheet';
import { SwipeRow } from '../../components/ui/SwipeRow';
import { useGo } from '../../components/navigation';
import { useAppStore } from '../../hooks/useAppStore';
import { fmtAmount, isLegacyLine, recipeItems } from '../../lib/kitchen';
import type { PlanLine, Unit } from '../../types';
import { addDays } from '../../utils/dates';
import { KitchenShell } from './KitchenShell';
import { WeekNav } from './WeekNav';
import { useWeek } from './useWeek';

/** The week's list: plain things and how much of them. Add a recipe and its ingredients land here. */
export function PlanPage() {
  const week = useWeek(s => s.week);
  const plan = useAppStore(s => s.plan);
  const { removePlanLine, restorePlanLine, copyPlanWeek, showToast } = useAppStore.getState();
  const go = useGo();
  const [recipeSheet, setRecipeSheet] = useState(false);
  const [editing, setEditing] = useState<PlanLine | 'new' | null>(null);

  const lines = useMemo(() => plan.filter(l => l.week === week && !isLegacyLine(l)).sort((a, b) => a.createdAt - b.createdAt), [plan, week]);
  const lastWeekCount = useMemo(() => plan.filter(l => l.week === addDays(week, -7) && !isLegacyLine(l)).length, [plan, week]);

  const remove = async (l: PlanLine) => {
    await removePlanLine(l.id);
    showToast(`${l.name} removed`, { actionLabel: 'Undo', onAction: () => { void restorePlanLine(l.id); } });
  };
  const copy = async () => {
    const n = await copyPlanWeek(addDays(week, -7), week);
    showToast(n ? `Copied ${n} item${n === 1 ? '' : 's'} from last week` : 'Nothing new to copy');
  };

  return (
    <KitchenShell title="Kitchen" subtitle="Week plan">
      <div className="space-y-3 pt-3">
        <WeekNav />

        {lines.length === 0 ? (
          <EmptyState
            icon="recipes" title="Nothing on the list"
            body="Add a recipe and its ingredients appear here with their amounts — or add things one by one."
            action={lastWeekCount > 0 ? <Button icon="copy" onClick={() => void copy()}>Copy last week’s list</Button> : undefined}
          />
        ) : (
          <Card className="!p-0 overflow-hidden" data-testid="plan-list">
            {lines.map(l => (
              <SwipeRow key={l.id} radius="" actionLabel="Remove" className="border-b border-line/70 last:border-b-0" onAction={() => void remove(l)}>
                <button type="button" onClick={() => setEditing(l)} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-surface2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[17px] font-semibold leading-snug truncate">{l.name}</span>
                    {l.from?.length ? <span className="block text-[12px] text-muted truncate">for {l.from.join(', ')}</span> : null}
                  </span>
                  <span className="text-[16px] font-bold tabular shrink-0">{fmtAmount(l.amount, l.unit) || <span className="text-muted font-medium text-[14px]">set amount</span>}</span>
                </button>
              </SwipeRow>
            ))}
          </Card>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <Button icon="recipes" onClick={() => setRecipeSheet(true)}>Add recipe</Button>
          <Button icon="plus" onClick={() => setEditing('new')}>Add item</Button>
        </div>
        {lines.length > 0 && <Button variant="primary" size="lg" block icon="cart" onClick={() => go('/shop')}>Go shopping</Button>}
        {lines.length > 0 && lastWeekCount > 0 && (
          <button type="button" className="w-full text-center text-[14px] text-accent font-medium h-10" onClick={() => void copy()}>Copy missing items from last week</button>
        )}
      </div>

      <RecipeSheet open={recipeSheet} onClose={() => setRecipeSheet(false)} week={week} />
      {editing && <ItemSheet key={editing === 'new' ? 'new' : editing.id} week={week} line={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onRemove={remove} />}
    </KitchenShell>
  );
}

function RecipeSheet({ open, onClose, week }: { open: boolean; onClose: () => void; week: string }) {
  const recipes = useAppStore(s => s.recipes);
  const foodMap = useAppStore(s => s.foodMap);
  const { addRecipeToPlan, showToast } = useAppStore.getState();
  const go = useGo();
  const [added, setAdded] = useState<Record<string, number>>({});
  return (
    <Sheet open={open} onClose={() => { setAdded({}); onClose(); }} title="Add a recipe" zIndex={70}>
      {recipes.length === 0 ? (
        <EmptyState icon="recipes" title="No recipes yet" body="Build a recipe once, then add it to any week."
          action={<Button variant="primary" onClick={() => { onClose(); go('/recipes/new'); }}>Create a recipe</Button>} />
      ) : (
        <div className="pb-2">
          <SectionTitle>Tap to put its ingredients on the list</SectionTitle>
          {recipes.map(r => {
            const items = recipeItems(r, id => foodMap.get(id));
            return (
              <button key={r.id} type="button" className="w-full flex items-center gap-3 py-3 text-left border-b border-line/60 active:opacity-60"
                onClick={async () => { await addRecipeToPlan(week, r); setAdded(a => ({ ...a, [r.id]: (a[r.id] ?? 0) + 1 })); showToast(`${r.name}: ${items.length} item${items.length === 1 ? '' : 's'} on the list`, { tone: 'success' }); }}>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold truncate">{r.name}</span>
                  <span className="block text-[13px] text-muted truncate">{items.map(i => i.name).join(', ')}</span>
                </span>
                {added[r.id] ? <span className="text-[12px] font-semibold text-accent px-2 py-1 rounded-lg bg-accentsoft">added ×{added[r.id]}</span> : null}
                <Icon name="plus" size={20} className="text-accent shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

type PickUnit = 'g' | 'kg' | 'ml' | 'L' | 'pcs';
const toPick = (amount: number | undefined, unit: Unit | undefined): { value: number | null; unit: PickUnit } => {
  const u = unit ?? 'g';
  if (amount != null && amount >= 1000 && u !== 'pcs') return { value: amount / 1000, unit: u === 'ml' ? 'L' : 'kg' };
  return { value: amount ?? null, unit: u };
};
const fromPick = (value: number, unit: PickUnit): { amount: number; unit: Unit } =>
  unit === 'kg' ? { amount: value * 1000, unit: 'g' } : unit === 'L' ? { amount: value * 1000, unit: 'ml' } : { amount: value, unit };

/** Add or change one item. Renaming a scanned product's item is remembered for that product. */
function ItemSheet({ week, line, onClose, onRemove }: { week: string; line: PlanLine | null; onClose: () => void; onRemove: (l: PlanLine) => Promise<void> }) {
  const { addPlanItem, savePlanLine, saveFood } = useAppStore.getState();
  const start = toPick(line?.amount, line?.unit);
  const [name, setName] = useState(line?.name ?? '');
  const [value, setValue] = useState<number | null>(start.value);
  const [unit, setUnit] = useState<PickUnit>(start.unit);

  const save = async () => {
    const clean = name.trim();
    if (!clean) return;
    const q = value != null && value > 0 ? fromPick(value, unit) : null;
    if (!line) {
      await addPlanItem(week, { name: clean, ...(q ?? {}) });
    } else {
      const { amount: _a, unit: _u, ...rest } = line; void _a; void _u;
      await savePlanLine({ ...rest, name: clean, ...(q ?? {}) });
      const food = line.foodId ? useAppStore.getState().foodMap.get(line.foodId) : undefined;
      if (food && food.source !== 'builtin' && clean !== line.name) await saveFood({ ...food, genericName: clean });
    }
    onClose();
  };

  return (
    <Sheet open onClose={onClose} zIndex={72} title={line ? 'Edit item' : 'Add item'}
      footer={
        <div className="flex gap-2">
          {line && <Button variant="danger" size="lg" icon="trash" aria-label="Remove item" onClick={() => { onClose(); void onRemove(line); }} />}
          <Button variant="primary" size="lg" block disabled={!name.trim()} onClick={() => void save()}>{line ? 'Save' : 'Add to the list'}</Button>
        </div>
      }>
      <form className="space-y-4 pt-1" onSubmit={e => { e.preventDefault(); void save(); }}>
        <Field label="What"><TextInput value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Bread" autoFocus={!line} autoCapitalize="sentences" /></Field>
        <Field label="How much (optional)"><NumInput value={value} onChange={setValue} suffix={unit} placeholder="–" aria-label="Amount" /></Field>
        <Segmented value={unit} onChange={setUnit} options={(['g', 'kg', 'ml', 'L', 'pcs'] as PickUnit[]).map(u => ({ value: u, label: u }))} />
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>Save</button>
      </form>
    </Sheet>
  );
}
