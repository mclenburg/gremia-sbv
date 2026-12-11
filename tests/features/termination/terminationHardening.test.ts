import { describe, expect, it, vi } from 'vitest';
import { TerminationProcessDetail } from '../../../src/app/features/termination/TerminationProcessDetail';
import type { TerminationHearingRecord } from '../../../src/domain/models/termination.model';
import { evaluateTerminationWarnings } from '../../../services/terminationWorkflowPolicy';
import { descendants, renderComponent, visibleText } from '../../helpers/renderedMarkup';

function process(overrides: Partial<TerminationHearingRecord> = {}): TerminationHearingRecord {
  return {
    id: 'termination-1',
    caseId: 'case-1',
    status: 'eingang',
    terminationType: 'ordentlich',
    protectionStatus: 'schwerbehindert',
    receivedAt: '2026-05-01T08:00:00.000Z',
    employerReason: 'betriebsbedingt',
    createdAt: '2026-05-01T08:00:00.000Z',
    updatedAt: '2026-05-01T08:00:00.000Z',
    ...overrides,
  };
}

describe('0.7.2 Kündigungsanhörung fachliche Härtung', () => {
  it('zeigt gespeicherte Stellungnahmedaten mit eindeutig verbundenen Eingabelabels ohne Änderung', () => {
    const onUpdate = vi.fn(async () => undefined);
    const { markup, tree } = renderComponent(TerminationProcessDetail, {
      process: process({ employerReason: 'Synthetischer Vortrag', missingInformation: 'Synthetische Nachforderung',
        sbvAssessment: 'Synthetische Bewertung', statement: 'Synthetische Stellungnahme', integrationOfficeDecision: 'Synthetische Entscheidung' }),
      onUpdate,
    });
    const nodes = descendants(tree);
    const fields = nodes.filter((node) => node.tag === 'textarea');
    expect(fields).toHaveLength(5);
    for (const field of fields) {
      expect(field.attrs.id).toBeTruthy();
      expect(nodes.filter((node) => node.tag === 'label' && node.attrs.for === field.attrs.id)).toHaveLength(1);
    }
    for (const value of ['Synthetischer Vortrag', 'Synthetische Nachforderung', 'Synthetische Bewertung', 'Synthetische Stellungnahme', 'Synthetische Entscheidung']) {
      expect(visibleText(markup)).toContain(value);
    }
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('behandelt unklaren Schutzstatus und fehlende Integrationsamt-Dokumentation als kritisch', () => {
    const warnings = evaluateTerminationWarnings(process({ protectionStatus: 'unklar', integrationOfficeRequestedAt: undefined, integrationOfficeDecisionAt: undefined }));
    expect(warnings.some((warning) => warning.level === 'critical' && warning.message.includes('Schutzstatus ist nicht geklärt'))).toBe(true);

    const protectedWarnings = evaluateTerminationWarnings(process({ protectionStatus: 'schwerbehindert', integrationOfficeRequestedAt: undefined, integrationOfficeDecisionAt: undefined }));
    expect(protectedWarnings.some((warning) => warning.level === 'critical' && warning.message.includes('Zustimmung des Integrationsamts'))).toBe(true);
  });

  it('erklärt die automatisch berechnete Stellungnahmefrist und zeigt die Kündigungsführung im Detailformular', () => {
    const { markup, tree } = renderComponent(TerminationProcessDetail, {
      process: process({ sbvStatementDueAt: undefined }),
      onUpdate: async () => undefined,
      onOpenTemplates: () => undefined,
    });

    const text = visibleText(markup);
    expect(text).not.toContain('Frist vorschlagen');
    expect(text).toContain('Die Stellungnahmefrist wird aus Eingang und Kündigungsart berechnet');
    expect(text).toContain('Kündigungsanhörung-Statusführung');
    expect(descendants(tree).some((node) => node.attrs.class?.includes('termination-guidance-actions'))).toBe(true);
  });
});
