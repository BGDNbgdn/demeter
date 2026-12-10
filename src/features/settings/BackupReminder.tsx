import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { useAppStore } from '../../hooks/useAppStore';

/**
 * Gentle nudge to export a backup (Safari can evict site data if a web app is unused for a long time).
 * Lives at the top of Settings only (not on Today) and scrolls to the backup section.
 */
export function BackupReminder() {
  const settings = useAppStore(s => s.settings);
  const logCount = useAppStore(s => s.logs.length);
  const [hidden, setHidden] = useState(false);
  const days = settings.backupReminderDays;
  if (hidden || !days || logCount < 5) return null;
  const last = settings.lastExportAt ?? settings.createdAt;
  const age = Math.floor((Date.now() - last) / 86_400_000);
  if (age < days) return null;
  return (
    <div className="glass mt-3 mb-2 flex items-center gap-3 rounded-[22px] px-4 py-3 text-[14px]" data-testid="backup-reminder">
      <Icon name="shield" className="text-accent shrink-0" />
      <button className="flex-1 text-left" onClick={() => document.getElementById('backup')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
        {settings.lastExportAt ? `Last backup was ${age} days ago.` : 'You have not backed up yet.'} <b className="text-accent">Export a backup</b>
      </button>
      <button aria-label="Dismiss" className="text-muted h-8 w-8 shrink-0" onClick={() => setHidden(true)}><Icon name="x" size={18} /></button>
    </div>
  );
}
