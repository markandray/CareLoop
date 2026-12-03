import { AdvanceDemoClockRequestSchema, type CaseDetailAdmin } from '@careloop/shared';
import { describe, expect, it } from 'vitest';
import { getAdminCaseScreen } from '../lib/admin-case';
import { clockResultMessage, validateClockAdvance } from '../lib/admin-clock';
import { loadAdminPages, summarizeCases, type AdminSummaryCase } from '../lib/admin-summary';

const time = '2026-03-29T00:30:00.000Z';
const id = '11111111-1111-1111-1111-111111111111';
const newCase: AdminSummaryCase = {
  id: 'CL-1001', state: 'NEW', urgencyLabel: null, intakeUrgency: 'URGENT',
  owner: { kind: 'UNASSIGNED' }, escalationLevel: 'LEVEL_0',
};

describe('admin case metrics', () => {
  it('initializes every workflow, closure, attention and escalation bucket for empty lists', () => {
    const result = summarizeCases([], []);
    expect(result).toMatchObject({ total: 0, open: 0, closed: 0, urgent: 0, unassigned: 0 });
    expect(Object.values(result.states)).toEqual(Array(8).fill(0));
    expect(Object.values(result.closureReasons)).toEqual(Array(6).fill(0));
    expect(result.attentionLevels).toEqual({ LOW: 0, MEDIUM: 0, HIGH: 0, UNKNOWN: 0 });
    expect(result.escalationLevels).toEqual({ LEVEL_0: 0, LEVEL_1: 0, LEVEL_2: 0, LEVEL_3: 0 });
  });

  it('counts mixed states and excludes closed cases from operational metrics', () => {
    const result = summarizeCases([
      newCase,
      { ...newCase, id: 'CL-1002', state: 'REFERRAL_PENDING', urgencyLabel: 'ROUTINE',
        owner: { kind: 'QUEUE', role: 'COORDINATOR', providerId: id }, escalationLevel: 'LEVEL_2',
        attention: { level: 'MEDIUM', score: 45 } },
      { ...newCase, id: 'CL-1003', state: 'CLOSED', closureReason: 'COMPLETED_CARE' },
      { ...newCase, id: 'CL-1004', state: 'CLOSED', closureReason: 'NOT_CONFIRMED' },
      { ...newCase, id: 'CL-1005', state: 'CLOSED' },
    ], [
      { caseId: 'CL-1001', attentionLevel: 'LOW' },
      { caseId: 'CL-1002', attentionLevel: 'HIGH' },
      { caseId: 'CL-1003', attentionLevel: 'MEDIUM' },
      { caseId: 'CL-9000', attentionLevel: 'HIGH' },
    ]);
    expect(result).toMatchObject({
      total: 5, open: 2, closed: 3, urgent: 1, unassigned: 1,
      states: { NEW: 1, REFERRAL_PENDING: 1, CLOSED: 3 },
      closureReasons: { COMPLETED_CARE: 1, NOT_CONFIRMED: 1, UNKNOWN: 1 },
      attentionLevels: { LOW: 1, MEDIUM: 0, HIGH: 1 },
      escalationLevels: { LEVEL_0: 1, LEVEL_2: 1 },
    });
  });

  it('uses the case-list attention value when the attention list has no match', () => {
    const result = summarizeCases([{ ...newCase, attention: { level: 'MEDIUM', score: 30 } }], []);
    expect(result.attentionLevels.MEDIUM).toBe(1);
  });

  it.each([9, 10, 11])('follows cursors through at most ten of %i available pages', async (available) => {
    const cursors: (string | null)[] = [];
    const result = await loadAdminPages(async (query) => {
      expect(query.get('limit')).toBe('100');
      cursors.push(query.get('cursor'));
      const page = cursors.length;
      return {
        items: Array.from({ length: 100 }, (_, index) => ({ ...newCase, id: `CL-${page * 100 + index}` })),
        nextCursor: page < available ? `page-${page + 1}` : null,
      };
    });
    expect(cursors).toEqual([null, ...Array.from({ length: Math.min(available, 10) - 1 }, (_, index) => `page-${index + 2}`)]);
    expect(summarizeCases(result.items, []).total).toBe(Math.min(available, 10) * 100);
    expect(result.capped).toBe(available > 10);
  });
});

describe('admin demo clock', () => {
  it.each(['0', '-1', '1.5', '', '1e2'])('rejects %j as a custom amount', (amount) => {
    expect(validateClockAdvance(amount, 'HOURS')).toBeNull();
  });

  it.each([
    ['MINUTES', 1, 43200], ['HOURS', 60, 720], ['DAYS', 1440, 30],
  ] as const)('validates %s and its exact 30-day boundary', (unit, minuteFactor, max) => {
    expect(validateClockAdvance('1', unit)).toEqual({ amount: 1, unit });
    expect(validateClockAdvance(String(max + 1), unit)).toBeNull();
    const body = AdvanceDemoClockRequestSchema.parse(validateClockAdvance(String(max), unit));
    const byUnit = { MINUTES: 1, HOURS: 60, DAYS: 1440 };
    expect(body.amount * byUnit[body.unit]).toBe(max * minuteFactor);
  });

  it('preserves a large uneven duration in an accepted API payload', () => {
    const body = AdvanceDemoClockRequestSchema.parse(validateClockAdvance('701', 'HOURS'));
    expect(body.unit).toBe('DAYS');
    expect(body.amount * 86_400_000).toBe(701 * 3_600_000);
    expect(validateClockAdvance('483', 'MINUTES')).toBeNull();
    expect(validateClockAdvance('5', 'WEEKS')).toBeNull();
  });

  it('announces the new Dubai time and sweep count, including zero', () => {
    expect(clockResultMessage(time, 0)).toBe('New time: 29 Mar 2026, 04:30 (Asia/Dubai). The escalation sweep raised 0 escalations.');
    expect(clockResultMessage(time, 2)).toContain('The escalation sweep raised 2 escalations.');
    expect(clockResultMessage(time)).toBe('Clock reset. New time: 29 Mar 2026, 04:30 (Asia/Dubai).');
  });
});

describe('admin case screen', () => {
  it('accepts a full staff detail', () => {
    const detail: CaseDetailAdmin = {
      view: 'FULL', id: 'CL-1001', state: 'NEW', intakeUrgency: 'ROUTINE', urgencyLabel: null,
      dueAt: time, notifiedAt: null, acknowledgedAt: null, understandingConfirmedAt: null,
      escalationLevel: 'LEVEL_0', escalatedAt: null, reassignmentCount: 0, closureReason: null,
      closedAt: null, createdAt: time, updatedAt: time,
      intake: { resultCategory: 'Synthetic', preliminarySummary: '', recommendedAction: '', intakeUrgency: 'ROUTINE' },
      reviewDraft: { resultCategoryCode: null, nextStepCode: null, urgencyLabel: null, route: null, doctorNote: null, draftHash: null, complete: false },
      approved: { resultSummaryApproved: null, recommendedNextStep: null, urgencyLabel: null },
      reviewReadiness: { draftComplete: false, explanationsGenerated: false, explanationsApprovedEN: false,
        explanationsApprovedAR: false, resultReviewedDispatched: false },
      pathway: 'Screening', screeningType: 'Synthetic', resultCategory: 'Synthetic',
      resultSummaryApproved: null, recommendedNextStep: null,
      patient: { id, name: 'Demo patient', syntheticMrn: 'DEMO', dateOfBirth: '1990-01-01', preferredLanguage: 'EN', preferredChannel: 'PHONE' },
      originProvider: { id, name: 'Demo provider', nameAr: null, type: 'HOSPITAL' },
      owner: { kind: 'UNASSIGNED' }, attention: { level: 'LOW', score: 0 },
      referrals: [], appointments: [], explanations: [], events: [],
    };
    expect(getAdminCaseScreen(detail)).toEqual({ view: 'FULL', data: detail });
  });

  it.each([null, {}, { view: 'FULL' }, { view: 'REFERRAL_PACKET' }, { view: 'OTHER' }])(
    'returns unavailable for %j', (response) => {
      expect(getAdminCaseScreen(response)).toEqual({ view: 'UNAVAILABLE' });
    },
  );
});
