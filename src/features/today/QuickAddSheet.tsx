import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Field, TextInput } from '../../components/ui/misc';
import { NumInput } from '../../components/ui/NumInput';
import { Sheet } from '../../components/ui/Sheet';
import { Chip } from '../../components/ui/WeightInput';
import { useAppStore } from '../../hooks/useAppStore';
import { useUI } from '../../hooks/useUI';
import { fmtNum } from '../../lib/engine';
import { buildManualLogEntry, recentManualEntries } from '../../lib/logging';
import { MEAL_TYPES, type MealType } from '../../types';
import { defaultMealForNow } from '../../utils/dates';
import { MEAL_LABEL } from '../foods/LogFoodSheet';

export function QuickAddSheet() {
  const open = useUI(s => s.quickAddOpen);
  if (!open) return null;
  return <Inner />;
}

function Inner() {
  const addLog = useAppStore(s => s.addLog);
  const date = useAppStore(s => s.selectedDate);
  const showToast = useAppStore(s => s.showToast);
  const logs = useAppStore(s => s.logs);
  const recent = useMemo(() => recentManualEntries(logs, 5), [logs]);
  const close = () => useUI.setState({ quickAddOpen: false });
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [p, setP] = useState<number | null>(null);
  const [c, setC] = useState<number | null>(null);
  const [f, setF] = useState<number | null>(null);
  const [meal, setMeal] = useState<MealType>(defaultMealForNow());
  const ok = (kcal ?? 0) > 0 || (p ?? 0) > 0;
  const calcKcal = (p ?? 0) * 4 + (c ?? 0) * 4 + (f ?? 0) * 9;

  return (
    <Sheet open onClose={close} title="Quick add" footer={
      <Button variant="primary" size="lg" block disabled={!ok} onClick={async () => {
        await addLog(buildManualLogEntry({ date, mealType: meal, name: name.trim() || 'Quick add', macros: { protein: p ?? 0, carbs: c ?? 0, fat: f ?? 0, calories: kcal ?? calcKcal, fiber: 0 } }));
        showToast('Added', { tone: 'success' }); close();
      }}>Add to {MEAL_LABEL[meal].toLowerCase()}</Button>
    }>
      <div className="space-y-4 pt-1">
        <p className="text-[14px] text-muted">For restaurant meals or anything you only know the totals of.</p>
        {recent.length > 0 && (
          <div>
            <div className="text-[13px] font-medium text-muted mb-1.5 px-1">Again</div>
            <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-5 px-5" data-testid="quick-recent">
              {recent.map(e => (
                <button
                  key={e.id} type="button" className="glass-btn shrink-0 max-w-[230px] rounded-2xl px-3.5 py-2 text-left active:opacity-70"
                  onClick={() => { setName(e.name); setKcal(e.calories); setP(e.protein); setC(e.carbs); setF(e.fat); }}
                >
                  <span className="block text-[15px] font-semibold truncate">{e.name}</span>
                  <span className="block text-[12px] text-muted tabular whitespace-nowrap">{fmtNum(e.calories, 0)} kcal · {fmtNum(e.protein, 0)} g protein</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Name (optional)"><TextInput value={name} onChange={e => setName(e.target.value)} placeholder="Restaurant dinner" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={<span style={{ color: 'var(--protein)' }}>Protein</span>}><NumInput value={p} onChange={setP} suffix="g" placeholder="0" /></Field>
          <Field label={<span style={{ color: 'var(--calories)' }}>Calories</span>}><NumInput value={kcal} onChange={setKcal} suffix="kcal" placeholder={calcKcal ? String(Math.round(calcKcal)) : '0'} /></Field>
          <Field label={<span style={{ color: 'var(--carbs)' }}>Carbs</span>}><NumInput value={c} onChange={setC} suffix="g" placeholder="0" /></Field>
          <Field label={<span style={{ color: 'var(--fat)' }}>Fat</span>}><NumInput value={f} onChange={setF} suffix="g" placeholder="0" /></Field>
        </div>
        <div className="flex gap-2 overflow-x-auto scrollbar-none -mx-5 px-5">
          {MEAL_TYPES.map(m => <Chip key={m} active={meal === m} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</Chip>)}
        </div>
      </div>
    </Sheet>
  );
}
