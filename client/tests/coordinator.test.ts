import { describe, expect, it } from 'vitest';
import { ContactAttemptRequestSchema } from '@careloop/shared';
import { ApiError } from '../lib/api';
import {
  buildContactAttemptBody, coordinatorMayResolve, coordinatorNow, eligibleOwners,
  matchesQueueFilter, requiresResolutionDelayReason,
} from '../lib/coordinator';
import { reviewErrorMessage } from '../lib/doctor-review';
import { formatDueTime } from '../lib/doctor-worklist';

describe('coordinator rules', () => {
  it('filters medium and high attention and levels one through three', () => {
    for (const attentionLevel of ['LOW', 'MEDIUM', 'HIGH'] as const) {
      for (const escalationLevel of ['LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3'] as const) {
        const item = { attentionLevel, escalationLevel };
        expect(matchesQueueFilter(item, 'All')).toBe(true);
        expect(matchesQueueFilter(item, 'Needs attention')).toBe(attentionLevel !== 'LOW');
        expect(matchesQueueFilter(item, 'Escalated')).toBe(escalationLevel !== 'LEVEL_0');
      }
    }
  });

  it('uses simulated time for overdue markers and formats Dubai time', () => {
    const dueAt = '2026-11-10T12:00:00.000Z';
    const local = '2026-11-10T11:00:00.000Z';
    const clock = { now: '2026-11-10T13:00:00.000Z', offsetMs: 7200000, isSimulated: true };
    const row = { state: 'NEW', dueAt } as const;
    expect(formatDueTime(row, coordinatorNow(clock, local))).toEqual({
      relative: 'Overdue by 1 hr', overdue: true, dubai: '10 Nov 2026, 16:00',
    });
    expect(formatDueTime(row, coordinatorNow({ ...clock, isSimulated: false }, local)).relative).toBe('Due in 1 hr');
    expect(formatDueTime(row, dueAt).overdue).toBe(false);
    expect(formatDueTime({ ...row, state: 'CLOSED' }, clock.now).relative).toBe('No due date');
  });

  it('requires a delay reason only when overdue and allows only level one resolution', () => {
    expect([0, 1].map(requiresResolutionDelayReason)).toEqual([false, true]);
    expect((['LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3'] as const).map(coordinatorMayResolve))
      .toEqual([false, true, false, false]);
  });

  it('filters staff by the role expected in the state', () => {
    const doctor = { id: 'doc', name: 'Doctor', role: 'DOCTOR' } as const;
    const coordinator = { id: 'coord', name: 'Coordinator', role: 'COORDINATOR' } as const;
    const staff = [doctor, coordinator, { id: 'admin', name: 'Admin', role: 'ADMIN' } as const];
    for (const state of ['NEW', 'CONFIRMATION_PENDING', 'CARE_STARTED'] as const) {
      expect(eligibleOwners(staff, state)).toEqual([doctor]);
    }
    expect(eligibleOwners(staff, 'REFERRAL_PENDING')).toEqual([coordinator]);
  });

  it('validates contact bodies and drops milestone identifiers and blank fields', () => {
    const fields = { channel: 'PHONE', outcome: 'FAILED', notes: '  ', delayReason: '',
      milestoneState: 'NEW', referralId: 'ref', appointmentId: 'apt' };
    const result = buildContactAttemptBody(fields);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(ContactAttemptRequestSchema.parse(result.data)).toEqual({ channel: 'PHONE', outcome: 'FAILED' });
    }
    expect(buildContactAttemptBody({ ...fields, outcome: 'invalid' }).success).toBe(false);
  });

  it('maps dispatch failures and preserves shared doctor messages', () => {
    const evidence = new ApiError('EVIDENCE_MISSING', 'internal', 422);
    expect(reviewErrorMessage(evidence, 'dispatch')).toBe('An approved explanation is needed first');
    expect(reviewErrorMessage(new ApiError('CONFLICT', 'internal', 409), 'dispatch')).toBe('Already sent');
    expect(reviewErrorMessage(evidence)).toContain('evidence');
  });
});
