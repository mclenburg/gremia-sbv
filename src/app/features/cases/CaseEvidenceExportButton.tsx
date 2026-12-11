import { useState } from 'react';
import { ToolbarButton } from '../../shared/components/IndustrialButton';
import { waitForBridge } from '../../core/bridge/waitForBridge';
import { useOptionalAnnouncer } from '../../shared/a11y/LiveRegionProvider';

/**
 * Erstellt den gerichtsfesten Nachweis zur Fallakte: Prüfung der Protokollkette,
 * Fingerabdruck-Abgleich aller Datensätze und Chronologie der Änderungen.
 */
export function CaseEvidenceExportButton({ caseId, caseNumber }: { caseId: string; caseNumber: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'status' | 'alert'; text: string } | null>(null);
  const announce = useOptionalAnnouncer();

  async function exportEvidence() {
    setBusy(true);
    setMessage(null);
    try {
      const bridge = await waitForBridge();
      if (!bridge?.cases) throw new Error('Falldienst ist nicht erreichbar.');
      const fileName = `nachweis-${caseNumber.replace(/[^\p{Letter}\p{Number}-]+/gu, '-')}.pdf`;
      const result = await bridge.cases.exportEvidence(caseId, fileName);
      if (!result.exported) return;
      const text = 'Nachweis zur Fallakte wurde gespeichert.';
      setMessage({ tone: 'status', text });
      announce?.(text, 'polite');
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : 'Nachweis konnte nicht erstellt werden.';
      setMessage({ tone: 'alert', text });
      announce?.(text, 'assertive');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="industrial-inline-summary" data-e2e="case-evidence-export">
      <ToolbarButton
        onClick={() => void exportEvidence()}
        disabled={busy}
        title="PDF mit Prüfung der Protokollkette und Abgleich aller Datensätze dieser Fallakte"
      >
        {busy ? 'Nachweis wird erstellt …' : 'Nachweis exportieren'}
      </ToolbarButton>
      {message && (
        <span role={message.tone} className={message.tone === 'alert' ? 'industrial-inline-warning' : undefined}>
          {message.text}
        </span>
      )}
    </div>
  );
}
