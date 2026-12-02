import { ApiErrorCodeSchema, TransitionEvidenceSchemas, TransitionRequestSchema, type CaseDetailDoctor } from '@careloop/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import { buildReviewEvidence, doctorNoteMaxLength, getReviewSteps, reviewDraftOptions, reviewErrorMessage, reviewFieldErrors, validateReviewDraft } from '../lib/doctor-review';
import { reviewCodeLabels } from '../lib/i18n/en';

const combinations = Array.from({ length: 32 }, (_, mask): CaseDetailDoctor['reviewReadiness'] => ({
  draftComplete: Boolean(mask & 1),
  explanationsGenerated: Boolean(mask & 2),
  explanationsApprovedEN: Boolean(mask & 4),
  explanationsApprovedAR: Boolean(mask & 8),
  resultReviewedDispatched: Boolean(mask & 16),
}));

describe('doctor review steps', () => {
  it.each(combinations)('selects one current step and explains locked steps for %j', (readiness) => {
    const steps = getReviewSteps(readiness, []);
    const currentIndex = !readiness.draftComplete ? 0
      : !readiness.explanationsGenerated ? 1
      : !readiness.explanationsApprovedEN || !readiness.explanationsApprovedAR ? 2 : 3;
    expect(steps.map((step) => step.status)).toEqual(
      steps.map((_, index) => index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'locked'),
    );
    expect(steps.filter((step) => step.status === 'locked').every((step) => step.reason)).toBe(true);
  });

  it('uses the server current flag to explain regeneration after a stale approval', () => {
    const steps = getReviewSteps({ ...combinations[0], draftComplete: true }, [{ current: false, status: 'APPROVED' }]);
    expect(steps[2].reason).toMatch(/regenerate/i);
  });
});

const english = { id: '11111111-1111-4111-8111-111111111111', language: 'EN', status: 'APPROVED', current: true } as const;
const arabic = { id: '22222222-2222-4222-8222-222222222222', language: 'AR', status: 'APPROVED', current: true } as const;

describe('REVIEW_CASE evidence', () => {
  it('submits exactly the shared shape with current approved IDs in language order', () => {
    const evidence = buildReviewEvidence([{ ...english, id: arabic.id, current: false }, arabic, english]);
    expect(evidence).toEqual({ approvedExplanationIds: [english.id, arabic.id] });
    expect(TransitionEvidenceSchemas.REVIEW_CASE.safeParse(evidence).success).toBe(true);
    expect(TransitionRequestSchema.safeParse({ transitionKey: 'REVIEW_CASE', expectedState: 'NEW', evidence }).success).toBe(true);
  });

  it('rejects missing, stale, unapproved, duplicate, and malformed evidence', () => {
    expect(buildReviewEvidence([english])).toBeNull();
    expect(buildReviewEvidence([english, { ...arabic, current: false }])).toBeNull();
    expect(buildReviewEvidence([english, { ...arabic, status: 'DRAFT' }])).toBeNull();
    expect(buildReviewEvidence([english, { ...arabic, id: english.id }])).toBeNull();
    expect(buildReviewEvidence([english, { ...arabic, id: 'invalid' }])).toBeNull();
  });
});

describe('doctor review errors', () => {
  const expectedText = {
    INVALID_TRANSITION: 'current case state',
    EVIDENCE_MISSING: 'evidence is missing',
    FORBIDDEN: 'permission',
    CONSENT_REQUIRED: 'consent',
    NOT_FOUND: 'could not be found',
    VALIDATION_ERROR: 'Check the information',
    UNAUTHENTICATED: 'Sign in',
    DELAY_REASON_REQUIRED: 'delay reason',
    RATE_LIMITED: 'Wait',
    CONFLICT: 'case changed',
    INTERNAL_ERROR: 'could not complete',
  };

  it.each(ApiErrorCodeSchema.options)('maps %s to friendly copy without using raw text', (code) => {
    const message = reviewErrorMessage(new ApiError(code, 'private server detail', 400));
    expect(message).toContain(expectedText[code]);
    expect(message).not.toContain('private server detail');
  });

  it('maps fetch failures and status zero to connection guidance', () => {
    expect(reviewErrorMessage(new TypeError('Failed to fetch'))).toContain('connection');
    expect(reviewErrorMessage(new ApiError('INTERNAL_ERROR', 'Network failed', 0))).toContain('connection');
  });

  it('maps validation details to known fields and friendly copy', () => {
    expect(reviewFieldErrors({ fieldErrors: { route: ['raw detail'], unknown: ['raw detail'] } }))
      .toEqual({ route: 'Select a valid option.' });
    expect(reviewFieldErrors({ unexpected: 'raw detail' })).toEqual({});
  });
});

const valid = {
  resultCategoryCode: 'FOLLOW_UP_NEEDED',
  nextStepCode: 'FOLLOW_UP_CLINICIAN',
  urgencyLabel: 'ROUTINE',
  route: 'CONFIRMATION',
};

describe('review draft form', () => {
  it('validates selected codes and allows an omitted note', () => {
    expect(validateReviewDraft(valid)).toEqual({ success: true, data: valid });
    expect(validateReviewDraft({ ...valid, route: '' }).success).toBe(false);
    expect(validateReviewDraft({ ...valid, nextStepCode: 'invalid' }).success).toBe(false);
    expect(validateReviewDraft({ ...valid, resultCategoryCode: null }).success).toBe(false);
    expect(validateReviewDraft({ ...valid, urgencyLabel: 'invalid' }).success).toBe(false);
  });

  it('enforces the shared note limit', () => {
    expect(doctorNoteMaxLength).toBeGreaterThan(0);
    expect(validateReviewDraft({ ...valid, doctorNote: 'a'.repeat(doctorNoteMaxLength ?? 0) }).success).toBe(true);
    const invalid = validateReviewDraft({ ...valid, doctorNote: 'a'.repeat((doctorNoteMaxLength ?? 0) + 1) });
    expect(invalid.success).toBe(false);
    if (!invalid.success) expect(reviewFieldErrors(invalid.error.flatten()).doctorNote).toContain('maximum');
  });

  it('labels every shared review option in English', () => {
    const options = Object.values(reviewDraftOptions).flat();
    expect(Object.keys(reviewCodeLabels).sort()).toEqual([...options].sort());
    for (const option of options) expect(reviewCodeLabels[option]).toMatch(/^[A-Z][a-z]/);
  });
});
