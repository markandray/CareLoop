import { describe, expect, it } from 'vitest';
import {
  CLOSED_ATTENTION_MESSAGE,
  NOT_PROVIDED_TEXT,
  SECTION_UNAVAILABLE_MESSAGE,
  formatEnumLabel,
  formatRecordEntries,
  formatStaffDubaiDateTime,
  getClosedCaseAttentionMessage,
  getIntakeDisplayFields,
  textOrNotProvided,
} from '../lib/doctor-case';

describe('doctor case helpers', () => {
  it('returns closed attention message only for CLOSED cases', () => {
    expect(getClosedCaseAttentionMessage('CLOSED')).toBe(CLOSED_ATTENTION_MESSAGE);
    expect(getClosedCaseAttentionMessage('NEW')).toBeNull();
    expect(getClosedCaseAttentionMessage('REFERRAL_PENDING')).toBeNull();
    expect(SECTION_UNAVAILABLE_MESSAGE).toContain('This section could not load');
  });

  it('formats enum labels and staff Dubai timestamps', () => {
    expect(formatEnumLabel('SCREENING_INTAKE')).toBe('Screening Intake');
    expect(formatEnumLabel('CASE_CREATED')).toBe('Case Created');
    expect(formatStaffDubaiDateTime('2026-03-29T00:30:00.000Z')).toBe('29 Mar 2026, 04:30');
  });

  it('formats evidence/event detail records safely', () => {
    expect(formatRecordEntries(null)).toEqual([]);
    expect(
      formatRecordEntries({
        preliminarySummary: 'Summary text',
        nestedObj: { a: 1 },
        optionalValue: null,
      }),
    ).toEqual([
      { label: 'preliminary Summary', value: 'Summary text' },
      { label: 'nested Obj', value: 'Structured detail' },
      { label: 'optional Value', value: 'Not provided' },
    ]);
  });

  it('formats intake fields and replaces empty values with Not provided', () => {
    expect(textOrNotProvided('  ')).toBe(NOT_PROVIDED_TEXT);
    expect(textOrNotProvided(null)).toBe(NOT_PROVIDED_TEXT);
    expect(textOrNotProvided(undefined)).toBe(NOT_PROVIDED_TEXT);
    expect(textOrNotProvided('  Abnormal finding  ')).toBe('Abnormal finding');

    expect(
      getIntakeDisplayFields({
        resultCategory: 'Actionable result',
        preliminarySummary: '',
        recommendedAction: '   ',
        intakeUrgency: 'URGENT',
      }),
    ).toEqual({
      resultCategory: 'Actionable result',
      preliminarySummary: 'Not provided',
      recommendedAction: 'Not provided',
      intakeUrgency: 'URGENT',
    });
  });
});
