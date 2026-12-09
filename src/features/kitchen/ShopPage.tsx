import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Card, EmptyState, SectionTitle } from '../../components/ui/misc';
import { useGo } from '../../components/navigation';
import { useAppStore } from '../../hooks/useAppStore';
import { useUI } from '../../hooks/useUI';
import { fmtAmount, shoppingList, shoppingText, type ShopRow } from '../../lib/kitchen';
import { addDays, formatShort } from '../../utils/dates';
import { cn } from '../../utils/cn';
import { KitchenShell } from './KitchenShell';
import { WeekNav } from './WeekNav';
import { useWeek } from './useWeek';

/** The week's list at the shop: tick as you go. What you already have at home is set aside. */
export function ShopPage() {
  const week = useWeek(s => s.week);
  const plan = useAppStore(s => s.plan);
  const pantry = useAppStore(s => s.pantry);
  const foodMap = useAppStore(s => s.foodMap);
  const { savePlanLine, showToast } = useAppStore.getState();
  const go = useGo();
  const [showHave, setShowHave] = useState(false);

  const lines = useMemo(() => plan.filter(l => l.week === week), [plan, week]);
  const list = useMemo(() => shoppingList(lines, pantry, id => foodMap.get(id)), [lines, pantry, foodMap]);
  const total = list.toBuy.length + list.have.length;
  const title = `Shopping list ${formatShort(week)} – ${formatShort(addDays(week, 6))}`;

  const share = async () => {
    const text = shoppingText(list, title);
    try {
      if (navigator.share) { await navigator.share({ title, text }); return; }
      await navigator.clipboard.writeText(text);
      showToast('List copied', { tone: 'success' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') showToast('Could not share the list', { tone: 'error' });
    }
  };

  const row = ({ line, inFridge, inPlace }: ShopRow, tickable: boolean) => (
    <button
      key={line.id} type="button" disabled={!tickable} aria-pressed={tickable ? !!line.done : undefined}
      onClick={() => void savePlanLine({ ...line, done: !line.done })}
      className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-line/70 last:border-b-0 active:bg-surface2"
    >
      <span className={cn('h-7 w-7 shrink-0 rounded-full flex items-center justify-center border-2', line.done || !tickable ? 'bg-grad border-transparent' : 'border-muted/50 text-transparent')} style={{ boxShadow: 'none' }}>
        <Icon name={tickable ? 'check' : inPlace === 'pantry' ? 'foods' : 'fridge'} size={15} strokeWidth={3} />
      </span>
      <span className="flex-1 min-w-0">
        <span className={cn('block text-[17px] font-semibold leading-snug truncate', (line.done || !tickable) && 'text-muted', line.done && 'line-through')}>{line.name}</span>
        {inFridge && !tickable ? <span className="block text-[12px] text-muted truncate">in your {inPlace === 'pantry' ? 'pantry' : 'fridge'}: {inFridge}</span> : null}
      </span>
      <span className={cn('text-[16px] font-bold tabular shrink-0', (line.done || !tickable) && 'text-muted')}>{fmtAmount(line.amount, line.unit)}</span>
    </button>
  );

  return (
    <KitchenShell title="Kitchen" subtitle="Shopping list">
      <div className="space-y-3 pt-3">
        <WeekNav />
        {total === 0 ? (
          <EmptyState icon="cart" title="No list for this week" body="Put recipes or items on the week’s plan first."
            action={<Button variant="primary" onClick={() => go('/plan')}>Open the plan</Button>} />
        ) : (
          <>
            <Card className="!p-4 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="text-[26px] font-bold tabular leading-tight">{list.remaining} <span className="text-[14px] text-muted font-medium">to buy</span></div>
              </div>
              <Button icon="upload" onClick={() => void share()} disabled={list.remaining === 0}>Share</Button>
            </Card>

            {list.toBuy.length > 0
              ? <Card className="!p-0 overflow-hidden" data-testid="shop-list">{list.toBuy.map(r => row(r, true))}</Card>
              : <EmptyState icon="check" title="Nothing to buy" body="Everything on this week’s list is already at home." />}

            {list.have.length > 0 && (
              <div>
                <button type="button" className="w-full flex items-center justify-between px-1 pt-2 pb-2 text-[13px] uppercase tracking-wider font-semibold text-muted" onClick={() => setShowHave(v => !v)} aria-expanded={showHave}>
                  <span>Already at home ({list.have.length})</span>
                  <Icon name={showHave ? 'chevD' : 'chevR'} size={16} />
                </button>
                {showHave && <Card className="!p-0 overflow-hidden">{list.have.map(r => row(r, false))}</Card>}
              </div>
            )}

            <SectionTitle>Back home</SectionTitle>
            <Button block icon="scan" onClick={() => useUI.setState({ scanOpen: true, scanPlace: 'auto' })}>Scan what you bought</Button>
            <p className="text-[12px] text-muted px-1">Any brand counts: scanning puts the exact product (with its own macros) in your fridge or pantry.</p>
          </>
        )}
      </div>
    </KitchenShell>
  );
}
