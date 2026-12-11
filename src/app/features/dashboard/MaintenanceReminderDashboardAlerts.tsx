import { useEffect, useState } from 'react';
import { DatabaseBackup, Stamp } from 'lucide-react';
import type { MaintenanceReminders } from '../../../domain/models/compliance.model';
import { waitForBridge } from '../../core/bridge/waitForBridge';
import { formatDateShort } from '../../shared/format/dates';

/** Erinnert an Sicherung und festgehaltenen Kettenstand, wenn Änderungen zu lange ungesichert sind. */
export function MaintenanceReminderDashboardAlerts({ onOpenSettings, onOpenCompliance }: { onOpenSettings: () => void; onOpenCompliance: () => void }) {
  const [reminders, setReminders] = useState<MaintenanceReminders | null>(null);
  useEffect(() => {
    let active = true;
    waitForBridge()
      .then((bridge) => bridge?.compliance?.maintenanceReminders())
      .then((status) => { if (active) setReminders(status ?? null); })
      .catch(() => { if (active) setReminders(null); });
    return () => { active = false; };
  }, []);
  if (!reminders) return null;
  return <>
    {reminders.backup.due && (
      <button type="button" className="industrial-card dashboard-focus-card" data-e2e="backup-reminder" onClick={onOpenSettings}>
        <span className="dashboard-focus-marker dashboard-focus-marker-warning">Handlungsbedarf</span>
        <DatabaseBackup className="industrial-icon-md" aria-hidden="true" />
        <strong>Sicherung erstellen</strong>
        <span>{reminders.backup.lastAt
          ? `Letzte Sicherung am ${formatDateShort(reminders.backup.lastAt)}; seither ${reminders.backup.uncoveredChanges} Änderung(en).`
          : `Noch keine Sicherung erstellt; ${reminders.backup.uncoveredChanges} Änderung(en) sind ungesichert.`} Unter Einstellungen › Sicherheit.</span>
      </button>
    )}
    {reminders.chainAnchor.due && (
      <button type="button" className="industrial-card dashboard-focus-card" data-e2e="chain-anchor-reminder" onClick={onOpenCompliance}>
        <span className="dashboard-focus-marker dashboard-focus-marker-attention">Prüfen</span>
        <Stamp className="industrial-icon-md" aria-hidden="true" />
        <strong>Kettenstand festhalten</strong>
        <span>{reminders.chainAnchor.lastAt
          ? `Zuletzt festgehalten am ${formatDateShort(reminders.chainAnchor.lastAt)}.`
          : 'Noch kein Kettenstand außerhalb der Anwendung festgehalten.'} Stärkt die Beweiskraft der Dokumentation.</span>
      </button>
    )}
  </>;
}
