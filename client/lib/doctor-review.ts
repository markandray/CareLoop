import {
  ReviewDraftFieldsSchema,
  TransitionEvidenceSchemas,
  type ApiErrorCode,
  type CaseDetailDoctor,
  type ExplanationDto,
  type ReviewDraftFields,
} from '@careloop/shared';
import { z } from 'zod';
import { ApiError } from './api';

export const reviewDraftOptions = {
  resultCategoryCode: ReviewDraftFieldsSchema.shape.resultCategoryCode.options,
  nextStepCode: ReviewDraftFieldsSchema.shape.nextStepCode.options,
  urgencyLabel: ReviewDraftFieldsSchema.shape.urgencyLabel.options,
  route: ReviewDraftFieldsSchema.shape.route.options,
};

export const doctorNoteMaxLength = ReviewDraftFieldsSchema.shape.doctorNote.unwrap().maxLength ?? undefined;
export const validateReviewDraft = (input: unknown) => ReviewDraftFieldsSchema.safeParse(input);

type Readiness = CaseDetailDoctor['reviewReadiness'];
type ExplanationStatus = Pick<ExplanationDto, 'current' | 'status'>;
type Step = { label: string; status: 'done' | 'current' | 'locked'; reason?: string };

export function getReviewSteps(readiness: Readiness, explanations: readonly ExplanationStatus[]): Step[] {
  const { draftComplete, explanationsGenerated, explanationsApprovedEN, explanationsApprovedAR } = readiness;
  const approved = explanationsApprovedEN && explanationsApprovedAR;
  const stale = explanations.some((item) => !item.current && item.status === 'APPROVED');
  return [
    { label: 'Draft', status: draftComplete ? 'done' : 'current' },
    {
      label: 'Generate',
      status: !draftComplete ? 'locked' : explanationsGenerated ? 'done' : 'current',
      reason: !draftComplete ? 'Save a complete review draft first.' : undefined,
    },
    {
      label: 'Approve',
      status: !explanationsGenerated || !draftComplete ? 'locked' : approved ? 'done' : 'current',
      reason: !explanationsGenerated || !draftComplete
        ? stale ? 'Regenerate the explanations for the updated draft first.' : 'Generate both explanations first.'
        : undefined,
    },
    {
      label: 'Mark reviewed',
      status: draftComplete && explanationsGenerated && approved ? 'current' : 'locked',
      reason: draftComplete && explanationsGenerated && approved ? undefined : 'Approve both current explanations first.',
    },
  ];
}

export function buildReviewEvidence(explanations: readonly Pick<ExplanationDto, 'id' | 'language' | 'current' | 'status'>[]) {
  const approvedExplanationIds = (['EN', 'AR'] as const).map((language) =>
    explanations.find((item) => item.current && item.status === 'APPROVED' && item.language === language)?.id);
  const result = TransitionEvidenceSchemas.REVIEW_CASE.safeParse({ approvedExplanationIds });
  return result.success ? result.data : null;
}

const errorMessages: Record<ApiErrorCode, string> = {
  CONFLICT: 'This case changed. Reload the page and try again.',
  EVIDENCE_MISSING: 'Required workflow evidence is missing. Reload the case and check the current requirements.',
  DELAY_REASON_REQUIRED: 'A delay reason is required for this action.',
  FORBIDDEN: 'You do not have permission to complete this action.',
  NOT_FOUND: 'This case or explanation could not be found.',
  VALIDATION_ERROR: 'Check the information provided and try again.',
  RATE_LIMITED: 'Wait a moment before trying again.',
  UNAUTHENTICATED: 'Sign in again to continue.',
  CONSENT_REQUIRED: 'Active consent is required for this action.',
  INVALID_TRANSITION: 'This action is unavailable in the current case state. Reload the case.',
  INTERNAL_ERROR: 'We could not complete this action. Try again.',
};

export function reviewErrorMessage(error: unknown, action?: 'dispatch' | { consentProviderName: string }): string {
  if (error instanceof ApiError) {
    if (error.code === 'CONSENT_REQUIRED' && typeof action === 'object') {
      return `The patient has not agreed to share information with ${action.consentProviderName}. Ask the patient for consent, then try again.`;
    }
    if (action === 'dispatch') {
      if (error.status === 409) return 'Already sent';
      if (error.status === 422 && error.code === 'EVIDENCE_MISSING') {
        return 'An approved explanation is needed first';
      }
    }
    return error.status === 0 ? 'We could not connect. Check your connection and try again.' : errorMessages[error.code];
  }
  if (error instanceof TypeError) return 'We could not connect. Check your connection and try again.';
  return errorMessages.INTERNAL_ERROR;
}

const validationDetailsSchema = z.object({ fieldErrors: z.record(z.array(z.string())) });

export function reviewFieldErrors(details: unknown): Partial<Record<keyof ReviewDraftFields, string>> {
  const parsed = validationDetailsSchema.safeParse(details);
  if (!parsed.success) return {};
  const fields = parsed.data.fieldErrors;
  return {
    ...Object.fromEntries(Object.keys(reviewDraftOptions)
      .filter((field) => fields[field]?.length)
      .map((field) => [field, 'Select a valid option.'])),
    ...(fields.doctorNote?.length && { doctorNote: `Check the doctor note (maximum ${doctorNoteMaxLength} characters).` }),
  };
}
