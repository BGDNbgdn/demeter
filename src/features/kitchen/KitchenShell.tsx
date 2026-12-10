import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PageHeader, Segmented } from '../../components/ui/misc';
import { useGo } from '../../components/navigation';

const VIEWS = [
  { value: '/fridge', label: 'Fridge' },
  { value: '/pantry', label: 'Pantry' },
  { value: '/cooked', label: 'Cooked' },
  { value: '/plan', label: 'Plan' },
  { value: '/shop', label: 'Shop' },
];

/** Shared frame of the Kitchen views: My fridge · My pantry · Cooked dishes · Week plan · Shopping list. */
export function KitchenShell({ title, subtitle, right, children }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; children: ReactNode }) {
  const { pathname } = useLocation();
  const go = useGo();
  const current = VIEWS.find(v => v.value === pathname)?.value ?? '/fridge';
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} right={right} />
      <main className="px-4 pb-8 max-w-xl mx-auto">
        <div className="pt-3 pb-1">
          <Segmented value={current} onChange={v => go(v)} options={VIEWS} />
        </div>
        {children}
      </main>
    </>
  );
}
