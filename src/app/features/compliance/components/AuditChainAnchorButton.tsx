import { useState } from 'react';
import { ToolbarButton } from '../../../shared/components/IndustrialButton';
import { waitForBridge } from '../../../core/bridge/waitForBridge';
import { useOptionalAnnouncer } from '../../../shared/a11y/LiveRegionProvider';

/**
 * „Kettenstand festhalten“: erzeugt ein Blatt mit dem aktuellen Prüfwert der
 * Audit-Kette zum Ausdrucken oder Versenden an ein eigenes Postfach.
 */
export function AuditChainAnchorButton() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'status' | 'alert'; text: string } | null>(null);
  const announce = useOptionalAnnouncer();

  async function exportAnchor() {
    setBusy(true);
    setMessage(null);
    try {
      const bridge = await waitForBridge();
      if (!bridge?.compliance) throw new Error('Compliance-Dienst ist nicht erreichbar.');
      const result = await bridge.compliance.exportAuditChainAnchor();
      if (!result.exported) return;
      const text = `Kettenstand bei Eintrag ${result.sequence} festgehalten. Bitte ausdrucken oder an ein eigenes Postfach senden.`;
      setMessage({ tone: 'status', text });
      announce?.(text, 'polite');
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : 'Kettenstand konnte nicht festgehalten werden.';
      setMessage({ tone: 'alert', text });
      announce?.(text, 'assertive');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="industrial-inline-summary" data-e2e="audit-chain-anchor">
      <ToolbarButton
        onClick={() => void exportAnchor()}
        disabled={busy}
        title="Aktuellen Prüfwert des Protokolls als PDF zum Ausdrucken oder Versenden speichern"
      >
        {busy ? 'Kettenstand wird festgehalten …' : 'Kettenstand festhalten'}
      </ToolbarButton>
      {message && (
        <span role={message.tone} className={message.tone === 'alert' ? 'industrial-inline-warning' : undefined}>
          {message.text}
        </span>
      )}
    </div>
  );
}
