import { describe, expect, it } from 'vitest';
import type { ReferralPacket } from '@careloop/shared';
import {
  CASE_STATE_LABELS,
  filterIncomingReferrals,
  filterWorklist,
  formatDueTime,
  getDoctorErrorMessage,
  getWorklistTab,
  sortIncomingReferrals,
  sortWorklist,
} from '../lib/doctor-worklist';

describe('doctor worklist helpers', () => {
  it('maps every workflow state to a staff label and worklist tab', () => {
    expect(Object.keys(CASE_STATE_LABELS)).toHaveLength(8);
    expect(getWorklistTab('NEW')).toBe('needs-review');
    expect(getWorklistTab('CLOSED')).toBe('closed');
    for (const state of ['CLINICIAN_REVIEWED', 'CONFIRMATION_PENDING', 'REFERRAL_PENDING', 'REFERRAL_ACCEPTED', 'APPOINTMENT_SCHEDULED', 'CARE_STARTED'] as const) {
      expect(getWorklistTab(state)).toBe('in-progress');
      expect(CASE_STATE_LABELS[state]).toBeTruthy();
    }
  });

  it('formats due/overdue relative to fixed server time and in Dubai time', () => {
    const now = '2026-03-29T00:30:00.000Z';
    expect(formatDueTime({ state: 'NEW', dueAt: '2026-03-29T00:00:00.000Z' }, now)).toEqual({ relative: 'Overdue by 30 min', overdue: true, dubai: '29 Mar 2026, 04:00' });
    expect(formatDueTime({ state: 'NEW', dueAt: '2026-03-29T01:30:00.000Z' }, now).relative).toBe('Due in 1 hr');

  });

  it('returns one due-date label for missing dates and closed cases with a stored deadline', () => {
    const now = '2026-03-29T00:30:00.000Z';
    const noDueDate = { relative: 'No due date', overdue: false, dubai: null };
    expect(formatDueTime({ state: 'NEW', dueAt: null }, now)).toEqual(noDueDate);
    expect(formatDueTime({ state: 'CLOSED', dueAt: null }, now)).toEqual(noDueDate);
    expect(formatDueTime({ state: 'CLOSED', dueAt: '2026-03-29T00:00:00.000Z' }, now))
      .toEqual(noDueDate);
  });

  it('sorts by attention descending, then due time, with null dates last', () => {
    const rows = [
      { id: 'CL-0003', dueAt: null, attention: { level: 'LOW' as const, score: 10 } },
      { id: 'CL-0002', dueAt: '2026-03-30T00:00:00.000Z', attention: { level: 'MEDIUM' as const, score: 20 } },
      { id: 'CL-0001', dueAt: '2026-03-29T00:00:00.000Z', attention: { level: 'LOW' as const, score: 10 } },
    ];
    expect(sortWorklist(rows).map((row) => row.id)).toEqual(['CL-0002', 'CL-0001', 'CL-0003']);
  });

  it('filters urgency and provider-loaded patient/case search', () => {
    const rows = [
      { id: 'CL-0001', urgencyLabel: 'URGENT' as const, patient: { displayName: 'Amina Noor', syntheticMrn: 'MRN-01' } },
      { id: 'CL-0002', urgencyLabel: 'ROUTINE' as const, patient: { displayName: 'Omar Ali', syntheticMrn: 'MRN-02' } },
    ];
    expect(filterWorklist(rows, 'URGENT', 'amina')).toHaveLength(1);
    expect(filterWorklist(rows, 'ALL', 'MRN-02')[0]?.id).toBe('CL-0002');
  });

  it('maps API error codes to safe user messages', () => {
    expect(getDoctorErrorMessage('FORBIDDEN', 403)).toBe('access');
    expect(getDoctorErrorMessage('VALIDATION_ERROR', 400)).toBe('validation');
    expect(getDoctorErrorMessage('NETWORK_ERROR', 0)).toBe('network');
    expect(getDoctorErrorMessage('INTERNAL_ERROR', 500)).toBe('generic');
  });

  it('filters and sorts incoming referral packets using packet fields only', () => {
    const baseExplanation: ReferralPacket['approvedExplanation'] = {
      id: '11111111-1111-1111-1111-111111111111',
      language: 'EN',
      status: 'APPROVED',
      current: true,
      reviewNotice: 'NONE',
      notTranslatedNote: null,
      inputHash: 'a'.repeat(64),
      disclaimer: 'Disclaimer',
      sections: {
        resultMeaning: 'Meaning',
        nextStep: 'Next',
        meaningAndDiagnosis: 'Diagnosis',
        contactClinic: 'Contact',
        limitations: 'Limitations',
      },
    };
    const makePacket = (
      caseId: string,
      name: string,
      mrn: string,
      urgencyLabel: 'ROUTINE' | 'URGENT',
      updatedAt: string,
    ): ReferralPacket => ({
      view: 'REFERRAL_PACKET',
      referralId: '22222222-2222-2222-2222-222222222222',
      caseId,
      patient: {
        id: '33333333-3333-3333-3333-333333333333',
        name,
        syntheticMrn: mrn,
        dateOfBirth: '1980-01-01',
        preferredLanguage: 'EN',
        preferredChannel: 'PORTAL',
      },
      referralReason: 'Follow-up evaluation',
      approvedExplanation: baseExplanation,
      recommendedNextStep: 'Clinic consult',
      urgencyLabel,
      receivingProvider: {
        id: '44444444-4444-4444-4444-444444444444',
        name: 'Sheikh Khalifa Hospital',
        nameAr: 'مستشفى الشيخ خليفة',
        type: 'HOSPITAL',
      },
      status: 'PENDING',
      respondedAt: null,
      appointments: [],
      updatedAt,
    });

    const packets = [
      makePacket('CL-1004', 'Noura Al-Nuaimi', 'MRN-04', 'ROUTINE', '2026-03-30T00:00:00.000Z'),
      makePacket('CL-1006', 'John Miller', 'MRN-06', 'URGENT', '2026-03-29T00:00:00.000Z'),
    ];
    expect(sortIncomingReferrals(packets).map((p) => p.caseId)).toEqual(['CL-1006', 'CL-1004']);
    expect(filterIncomingReferrals(packets, 'URGENT', 'miller').map((p) => p.caseId)).toEqual(['CL-1006']);
    expect(filterIncomingReferrals(packets, 'ALL', 'MRN-04').map((p) => p.caseId)).toEqual(['CL-1004']);
  });
});
