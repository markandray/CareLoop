import { describe, expect, it } from 'vitest';
import { RecordAttendanceRequestSchema, TransitionEvidenceSchemas, TransitionRequestSchema, transitionMatrix } from '@careloop/shared';
import { convertDubaiDateTime } from '../lib/dubai-datetime';
import { buildTransitionRequest, isConfiguredTransition, transitionForms } from '../lib/transition-forms';
import { buildAttendanceBody, mayRecordAttendance, mayRejectReferral, mayResolveEscalation, maySubmitTransition } from '../lib/workflow-actions';

const id = '11111111-1111-4111-8111-111111111111';
const now = '2026-12-02T09:00:00.000Z';
const allValues = {
  toProviderId: id, referralId: id, closureProposalId: id,
  referralReason: ' Synthetic referral ', rejectionReason: 'Synthetic rejection',
  scheduledAt: '2026-12-03T13:00', location: 'Demo facility', delayReason: 'APPOINTMENT_RESCHEDULED',
  carePlan: 'Synthetic care plan', followUpAt: '2026-12-05T13:00',
  documentedReason: 'Synthetic closure reason', externalProviderName: 'Demo facility',
  facilityContact: 'Demo contact', handoverSummary: 'Synthetic handover',
  careCompletionSummary: 'Synthetic completion', postTreatmentFindings: 'Synthetic findings', surveillancePlan: 'Synthetic plan',
  clinicianId: id, signedAt: now, attendedAppointmentExists: 'true', receivingProviderConsentActive: 'true',
  authorized: 'true', ownerUserId: id, dueAt: now, closureReason: 'INVALID',
};

describe('workflow transition requests', () => {
  it('covers every workflow key besides intake and the dedicated review', () => {
    expect(Object.keys(transitionForms).sort()).toEqual(transitionMatrix
      .map((row) => row.key).filter((key) => key !== 'CREATE_CASE' && key !== 'REVIEW_CASE').sort());
    expect(isConfiguredTransition('toString')).toBe(false);
  });

  for (const row of transitionMatrix) {
    const { key, from } = row;
    if (!isConfiguredTransition(key) || from === 'none') continue;
    it(`validates and allowlists the request for ${key}`, () => {
      const result = buildTransitionRequest(key, allValues, from, { now });
      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(TransitionRequestSchema.parse(result.data)).toEqual(result.data);
      expect(TransitionEvidenceSchemas[key].parse(result.data.evidence)).toEqual(result.data.evidence);
      const expectedFields = row.evidenceFields.map((field) => field.split('=')[0].replace(/\?$/, ''))
        .filter((field) => field !== 'delayReason');
      expect(Object.keys(result.data.evidence).sort()).toEqual(expectedFields.sort());
      expect(Object.keys(result.data).sort()).toEqual([
        'evidence', 'expectedState', 'transitionKey', ...(key === 'RESCHEDULE_APPOINTMENT' ? ['delayReason'] : []),
      ].sort());
    });
  }

  it('omits blank options and refuses missing delay reasons and stale states', () => {
    expect(buildTransitionRequest('START_CARE', { carePlan: 'Plan', followUpAt: ' ' }, 'APPOINTMENT_SCHEDULED'))
      .toMatchObject({ success: true, data: { evidence: { carePlan: 'Plan' } } });
    expect(buildTransitionRequest('RESCHEDULE_APPOINTMENT', { ...allValues, delayReason: '' }, 'APPOINTMENT_SCHEDULED', { now }).success).toBe(false);
    expect(buildTransitionRequest('REASSIGN_REFERRAL', { ...allValues, delayReason: '' }, 'REFERRAL_PENDING', { needsDelayReason: true }).success).toBe(false);
    expect(buildTransitionRequest('REASSIGN_REFERRAL', allValues, 'REFERRAL_PENDING', { needsDelayReason: true }))
      .toMatchObject({ success: true, data: { delayReason: 'APPOINTMENT_RESCHEDULED' } });
    expect(buildTransitionRequest('ACCEPT_REFERRAL', allValues, 'REFERRAL_ACCEPTED').success).toBe(false);
  });

  it('validates future dates against an injected instant and limits follow-up to 180 days', () => {
    for (const scheduledAt of ['2026-12-02T13:00', '2026-12-02T12:59', '2026-02-30T13:00']) {
      expect(buildTransitionRequest('SCHEDULE_APPOINTMENT', { ...allValues, scheduledAt }, 'REFERRAL_ACCEPTED', { now }).success).toBe(false);
    }
    expect(buildTransitionRequest('SCHEDULE_APPOINTMENT', { ...allValues, scheduledAt: '2026-12-02T13:01' }, 'REFERRAL_ACCEPTED', { now }).success).toBe(true);
    expect(buildTransitionRequest('START_CARE', { ...allValues, followUpAt: '2027-12-02T13:00' }, 'APPOINTMENT_SCHEDULED', { now }).success).toBe(false);
  });
});

describe('Dubai workflow date conversion', () => {
  it.each([
    ['2026-12-02T09:05', '2026-12-02T05:05:00.000Z'],
    ['2026-01-01T00:15', '2025-12-31T20:15:00.000Z'],
    ['2028-02-29T23:59', '2028-02-29T19:59:00.000Z'],
  ])('round-trips %s and %s across Dubai and UTC', (local, utc) => {
    expect(convertDubaiDateTime(local, 'toUtc')).toBe(utc);
    expect(convertDubaiDateTime(utc, 'toLocal')).toBe(local);
  });

  it.each(['2026-02-29T11:45', '2026-07-14T24:00', '2026-07-14T11:45Z', ''])('rejects invalid wall time %s', (value) => {
    expect(convertDubaiDateTime(value, 'toUtc')).toBeNull();
  });
});

describe('appointment attendance', () => {
  it('validates each status and strips fields outside its contract', () => {
    expect(buildAttendanceBody('ATTENDED', 'OTHER', 'ignored')).toMatchObject({ success: true, data: { status: 'ATTENDED' } });
    const missed = buildAttendanceBody('MISSED', 'OTHER', ' Synthetic note ');
    expect(missed).toMatchObject({ success: true, data: { status: 'MISSED', delayReason: 'OTHER', note: 'Synthetic note' } });
    if (missed.success) expect(RecordAttendanceRequestSchema.parse(missed.data)).toEqual(missed.data);
    expect(buildAttendanceBody('MISSED', 'OTHER', ' ')).toMatchObject({ success: true, data: { status: 'MISSED', delayReason: 'OTHER' } });
    expect(buildAttendanceBody('MISSED').success).toBe(false);
    expect(buildAttendanceBody('SCHEDULED').success).toBe(false);
  });
});

describe('staff action visibility', () => {
  const pending = { actorProviderId: id, receivingProviderId: id, state: 'REFERRAL_PENDING', referralStatus: 'PENDING' } as const;
  const scheduled = { ...pending, role: 'COORDINATOR', state: 'APPOINTMENT_SCHEDULED', referralStatus: 'ACCEPTED' } as const;
  it('matches transition buttons to preview eligibility, current state and actor role', () => {
    const schedule = { transitionKey: 'SCHEDULE_APPOINTMENT', allowed: true };
    expect(maySubmitTransition(schedule, 'REFERRAL_ACCEPTED', 'COORDINATOR')).toBe(true);
    expect(maySubmitTransition(schedule, 'REFERRAL_ACCEPTED', 'DOCTOR')).toBe(false);
    expect(maySubmitTransition(schedule, 'REFERRAL_PENDING', 'COORDINATOR')).toBe(false);
    expect(maySubmitTransition({ ...schedule, allowed: false }, 'REFERRAL_ACCEPTED', 'COORDINATOR')).toBe(false);
    expect(maySubmitTransition({ ...schedule, transitionKey: 'UNKNOWN' }, 'REFERRAL_ACCEPTED', 'COORDINATOR')).toBe(false);
  });
  it('shows rejection to receiving staff on pending referrals', () => {
    expect(mayRejectReferral({ ...pending, role: 'DOCTOR' })).toBe(true);
    expect(mayRejectReferral({ ...pending, role: 'COORDINATOR' })).toBe(true);
    expect(mayRejectReferral({ ...pending, role: 'ADMIN' })).toBe(false);
    expect(mayRejectReferral({ ...pending, role: 'DOCTOR', actorProviderId: null })).toBe(false);
    expect(mayRejectReferral({ ...pending, role: 'DOCTOR', referralStatus: 'REJECTED' })).toBe(false);
    expect(mayRejectReferral({ ...pending, role: 'DOCTOR', state: 'CLOSED' })).toBe(false);
  });
  it('shows attendance to the receiving coordinator for a scheduled appointment', () => {
    expect(mayRecordAttendance(scheduled, 'SCHEDULED')).toBe(true);
    expect(mayRecordAttendance({ ...scheduled, role: 'DOCTOR' }, 'SCHEDULED')).toBe(false);
    expect(mayRecordAttendance({ ...scheduled, actorProviderId: 'other' }, 'SCHEDULED')).toBe(false);
    expect(mayRecordAttendance({ ...scheduled, state: 'CARE_STARTED' }, 'SCHEDULED')).toBe(false);
    expect(mayRecordAttendance(scheduled, 'MISSED')).toBe(false);
    expect(mayRecordAttendance(scheduled, 'ATTENDED')).toBe(false);
  });
  it('shows all three escalation levels to doctors and only level one to coordinators', () => {
    for (const level of ['LEVEL_1', 'LEVEL_2', 'LEVEL_3'] as const) {
      expect(mayResolveEscalation('DOCTOR', 'REFERRAL_PENDING', level)).toBe(true);
      expect(mayResolveEscalation('COORDINATOR', 'REFERRAL_PENDING', level)).toBe(level === 'LEVEL_1');
      expect(mayResolveEscalation('ADMIN', 'REFERRAL_PENDING', level)).toBe(false);
      expect(mayResolveEscalation('DOCTOR', 'CLOSED', level)).toBe(false);
    }
    expect(mayResolveEscalation('DOCTOR', 'REFERRAL_PENDING', 'LEVEL_0')).toBe(false);
  });
});
