import { describe, expect, it } from 'vitest';
import {
  calculateLegalDeadline,
  endOfLegalDayInstant,
  isGermanNationwideHoliday,
  isLegalWorkingDay,
} from '../../../src/domain/time/legalDeadlineCalculator';

describe('Fristberechnung nach §§ 187 ff. BGB', () => {
  it('zählt den Ereignistag nicht mit und endet mit Ablauf des letzten Tages in deutscher Zeit (§ 187 Abs. 1, § 188 Abs. 1 BGB)', () => {
    const result = calculateLegalDeadline({ event: '2026-03-02T09:15:00.000Z', period: { amount: 3, unit: 'days' }, shiftToNextWorkingDay: false });
    expect(result.endDate).toBe('2026-03-05');
    expect(result.dueAt).toBe('2026-03-05T22:59:59.999Z');
  });

  it('beendet Wochenfristen am Tag mit gleicher Benennung (§ 188 Abs. 2 BGB)', () => {
    const result = calculateLegalDeadline({ event: '2026-12-09', period: { amount: 1, unit: 'weeks' }, shiftToNextWorkingDay: false });
    expect(result.endDate).toBe('2026-12-16');
  });

  it('beendet Monatsfristen am Tag mit gleicher Zahl statt nach 30 Tagen', () => {
    expect(calculateLegalDeadline({ event: '2026-02-01', period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: false }).endDate).toBe('2026-03-01');
    expect(calculateLegalDeadline({ event: '2026-07-15', period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: false }).endDate).toBe('2026-08-15');
  });

  it('endet bei fehlendem Tag im Endmonat mit dessen letztem Tag (§ 188 Abs. 3 BGB)', () => {
    expect(calculateLegalDeadline({ event: '2026-01-31', period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: false }).endDate).toBe('2026-02-28');
    expect(calculateLegalDeadline({ event: '2028-01-31', period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: false }).endDate).toBe('2028-02-29');
    expect(calculateLegalDeadline({ event: '2026-12-31', period: { amount: 2, unit: 'months' }, shiftToNextWorkingDay: false }).endDate).toBe('2027-02-28');
  });

  it('bestimmt den Ereignistag nach deutscher Zeit, auch kurz vor Mitternacht UTC', () => {
    const result = calculateLegalDeadline({ event: '2026-06-30T22:30:00.000Z', period: { amount: 1, unit: 'weeks' }, shiftToNextWorkingDay: false });
    expect(result.endDate).toBe('2026-07-08');
    expect(result.dueAt).toBe('2026-07-08T21:59:59.999Z');
  });

  it('verschiebt bei Samstag, Sonntag oder bundesweitem Feiertag auf den nächsten Werktag, wenn das Gesetz es vorsieht (§ 193 BGB, § 64 Abs. 3 SGG)', () => {
    const saturday = calculateLegalDeadline({ event: '2026-11-12', period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: true });
    expect(saturday).toMatchObject({ endDate: '2026-12-14', shiftedFrom: '2026-12-12' });

    const christmas = calculateLegalDeadline({ event: '2026-11-25', period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: true });
    expect(christmas.endDate).toBe('2026-12-28');
    expect(christmas.shiftedFrom).toBe('2026-12-25');

    const goodFriday = calculateLegalDeadline({ event: '2026-03-20', period: { amount: 2, unit: 'weeks' }, shiftToNextWorkingDay: true });
    expect(goodFriday.endDate).toBe('2026-04-07');
    expect(goodFriday.shiftedFrom).toBe('2026-04-03');
  });

  it('verschiebt nicht, wenn die Frist bewusst konservativ ohne § 193 BGB geführt wird', () => {
    const result = calculateLegalDeadline({ event: '2026-12-18', period: { amount: 1, unit: 'weeks' }, shiftToNextWorkingDay: false });
    expect(result.endDate).toBe('2026-12-25');
    expect(result.shiftedFrom).toBeUndefined();
  });

  it('wechselt die Zeitverschiebung bei Sommer- und Winterzeit korrekt', () => {
    expect(endOfLegalDayInstant('2026-03-28')).toBe('2026-03-28T22:59:59.999Z');
    expect(endOfLegalDayInstant('2026-03-29')).toBe('2026-03-29T21:59:59.999Z');
    expect(endOfLegalDayInstant('2026-10-25')).toBe('2026-10-25T22:59:59.999Z');
  });

  it('weist ungültige Eingaben verständlich zurück', () => {
    expect(() => calculateLegalDeadline({ event: 'kein Datum', period: { amount: 1, unit: 'weeks' }, shiftToNextWorkingDay: false })).toThrow(/Fristbeginn/);
    expect(() => calculateLegalDeadline({ event: '2026-01-01', period: { amount: 0, unit: 'weeks' }, shiftToNextWorkingDay: false })).toThrow(/Fristdauer/);
  });
});

describe('Bundesweite gesetzliche Feiertage', () => {
  it('erkennt feste und bewegliche Feiertage', () => {
    for (const date of ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25', '2026-10-03', '2026-12-25', '2026-12-26']) {
      expect(isGermanNationwideHoliday(date), date).toBe(true);
    }
    expect(isGermanNationwideHoliday('2026-06-04')).toBe(false);
    expect(isGermanNationwideHoliday('2026-11-01')).toBe(false);
  });

  it('behandelt Wochenenden und Feiertage nicht als Werktage', () => {
    expect(isLegalWorkingDay('2026-12-12')).toBe(false);
    expect(isLegalWorkingDay('2026-12-13')).toBe(false);
    expect(isLegalWorkingDay('2026-12-25')).toBe(false);
    expect(isLegalWorkingDay('2026-12-28')).toBe(true);
  });
});
