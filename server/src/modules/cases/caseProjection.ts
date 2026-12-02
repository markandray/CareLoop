import {
  Prisma,
  type CaseEventType,
  type CaseState,
  type ClosureReason,
  type Language,
} from '@prisma/client';
import { isSafePatientDoctorNote } from '../explanation/validator';
import { ReviewDraftFieldsSchema } from '@careloop/shared';
import { hashExplanationInput } from '../explanation/provider';
import {
  CaseDetailAdminSchema,
  CaseDetailCoordinatorSchema,
  CaseDetailDoctorSchema,
  CaseDetailPatientSchema,
  type CaseListItemPatient,
  CaseEventDtoPatientSchema,
  type PatientEventLabelKey,
  CaseEventDtoStaffSchema,
  CaseListItemSchema,
  ReferralPacketSchema,
  type CaseDetailAdmin,
  type CaseDetailCoordinator,
  type CaseDetailDoctor,
  type CaseDetailPatient,
  type CaseEventDtoPatient,
  type CaseEventDtoStaff,
  type CaseListItem,
  type ReferralPacket,
} from '@careloop/shared';
import type { CaseActor } from './caseVisibility';

export const caseDetailInclude = {
  patient: { include: { user: true } },
  originProvider: true,
  ownerUser: true,
  ownerQueueProvider: true,
  referrals: {
    include: {
      toProvider: true,
      appointments: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  },
  explanations: { orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] },
  evidence: { where: { kind: 'SCREENING_INTAKE' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 1 },
  events: {
    include: { actor: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.ScreeningCaseInclude;

export type CaseProjectionRecord = Prisma.ScreeningCaseGetPayload<{
  include: typeof caseDetailInclude;
}>;

export const caseListInclude = { ownerUser: true } satisfies Prisma.ScreeningCaseInclude;
export type CaseListProjectionRecord = Prisma.ScreeningCaseGetPayload<{
  include: typeof caseListInclude;
}>;

export type CaseDetailProjection =
  | CaseDetailPatient
  | CaseDetailDoctor
  | CaseDetailCoordinator
  | CaseDetailAdmin;

export type CaseReadableProjection = CaseDetailProjection | ReferralPacket;

const stateCopy: Record<CaseState, { label: string; description: string }> = {
  NEW: {
    label: 'Under clinical review',
    description: 'Your screening result has been received and is being reviewed by a clinician.',
  },
  CLINICIAN_REVIEWED: {
    label: 'Next step planned',
    description: 'Your doctor has reviewed your result and recommended a follow-up plan.',
  },
  CONFIRMATION_PENDING: {
    label: 'Waiting for confirmation',
    description: 'Additional confirmatory testing has been requested to clarify your findings.',
  },
  REFERRAL_PENDING: {
    label: 'Referral in progress',
    description: 'A referral to a specialist clinic is being arranged.',
  },
  REFERRAL_ACCEPTED: {
    label: 'Referral accepted',
    description: 'The specialist clinic has accepted your referral and will book your visit.',
  },
  APPOINTMENT_SCHEDULED: {
    label: 'Appointment scheduled',
    description: 'Your follow-up appointment has been booked. Details and location are listed below.',
  },
  CARE_STARTED: {
    label: 'Care started',
    description: 'You have attended your appointment and your clinical care plan is underway.',
  },
  CLOSED: {
    label: 'Care closed',
    description: 'Your case has been closed.',
  },
};

const closureCopy: Record<ClosureReason, { label: string; description: string }> = {
  COMPLETED_CARE: {
    label: 'Care completed',
    description: 'Your recommended care pathway has been completed.',
  },
  PATIENT_DECLINED: {
    label: 'Care declined',
    description: 'You have indicated that you do not wish to proceed with further follow-up at this time.',
  },
  NOT_CONFIRMED: {
    label: 'Follow-up not required',
    description: 'Confirmatory tests showed that further follow-up is not required.',
  },
  UNREACHABLE_AFTER_ATTEMPTS: {
    label: 'Coordination paused',
    description: 'Our team was unable to reach you after multiple attempts. Please contact your clinic.',
  },
  TRANSFERRED_OUT: {
    label: 'Transferred to external care',
    description: 'Your care has been transferred to an external medical provider outside CareLoop.',
  },
};

export const patientEventLabelByType: Partial<Record<CaseEventType, PatientEventLabelKey>> = {
  CASE_CREATED: 'CASE_RECEIVED',
  CASE_REVIEWED: 'UNDER_REVIEW_COMPLETED',
  NOTIFICATION_SENT: 'UPDATE_SENT',
  NOTIFICATION_ACKNOWLEDGED: 'UPDATE_VIEWED',
  UNDERSTANDING_CONFIRMED: 'UNDERSTANDING_CONFIRMED',
  CONSENT_GRANTED: 'CONSENT_GRANTED',
  CONSENT_REVOKED: 'CONSENT_REVOKED',
  REFERRAL_CREATED: 'REFERRAL_STARTED',
  REFERRAL_ACCEPTED: 'REFERRAL_ACCEPTED',
  APPOINTMENT_SCHEDULED: 'APPOINTMENT_BOOKED',
  APPOINTMENT_RESCHEDULED: 'APPOINTMENT_CHANGED',
  CARE_STARTED: 'CARE_STARTED',
  CASE_CLOSED: 'CASE_CLOSED',
  CARE_DECLINED_BY_PATIENT: 'CARE_DECLINED_RECORDED',
};

export const hiddenPatientEventTypes: CaseEventType[] = [
  'CONFIRMATION_REQUESTED', 'REFERRAL_REASSIGNED', 'OWNER_ASSIGNED',
  'NOTIFICATION_QUEUED', 'EXPLANATION_GENERATED', 'EXPLANATION_APPROVED',
  'CONFIRMATORY_RESULT_RECORDED', 'APPOINTMENT_ATTENDED', 'APPOINTMENT_MISSED',
  'CONTACT_ATTEMPT_LOGGED', 'REFERRAL_REJECTED', 'CONSULT_REQUESTED',
  'CONSULT_ANSWERED', 'ESCALATION_RAISED', 'ESCALATION_CLEARED',
  'DELAY_REASON_RECORDED', 'CLOSURE_PROPOSED',
];

export function projectCaseForActor(
  row: CaseProjectionRecord,
  actor: CaseActor,
  attention?: { level: 'LOW' | 'MEDIUM' | 'HIGH'; score: number },
): CaseDetailProjection {
  const base = caseIdentity(row);
  const referrals = row.referrals.map((referral) => referralSummary(referral));
  const appointments = row.referrals.flatMap((referral) =>
    referral.appointments.map((appointment) => appointmentSummary(appointment)),
  );
  const approvedExplanations = row.explanations.filter(
    (explanation) => explanation.status === 'APPROVED',
  );

  switch (actor.role) {
    case 'PATIENT': {
      const language = row.patient.preferredLanguage;
      const approvedExplanation =
        latestExplanationFor(approvedExplanations, language) ??
        latestExplanationFor(approvedExplanations, 'EN') ??
        (approvedExplanations[0]
          ? explanationDto(approvedExplanations[0])
          : null);
      return CaseDetailPatientSchema.parse({
        ...projectPatientCaseListItem(row),
        approvedExplanation,
        referrals: row.referrals.map(projectPatientReferral),
        appointments: row.referrals.flatMap((referral) => referral.appointments.map(projectPatientAppointment)),
        events: row.events.flatMap((event) => {
          const projected = projectPatientCaseEvent(event, row.state, row.closureReason);
          return projected ? [projected] : [];
        }),
      });
    }
    case 'DOCTOR':
      return CaseDetailDoctorSchema.parse({
        ...base,
        ...fullStaffFields(row),
        pathway: row.pathway,
        screeningType: row.screeningType,
        resultCategory: row.resultCategory,
        resultSummaryApproved: row.resultSummaryApproved,
        recommendedNextStep: row.recommendedNextStep,
        patient: patientSummary(row),
        originProvider: providerSummary(row.originProvider),
        owner: caseOwner(row),
        ...(attention ? { attention } : {}),
        referrals,
        appointments,
        explanations: row.explanations.map(explanationDto),
        events: row.events.map(projectStaffCaseEvent),
      });
    case 'COORDINATOR': {
      const approvedExplanation =
        latestExplanationFor(approvedExplanations, row.patient.preferredLanguage) ??
        latestExplanationFor(approvedExplanations, 'EN') ??
        (approvedExplanations[0]
          ? explanationDto(approvedExplanations[0])
          : null);
      return CaseDetailCoordinatorSchema.parse({
        ...base,
        view: 'FULL',
        pathway: row.pathway,
        screeningType: row.screeningType,
        approvedExplanation,
        recommendedNextStep: row.recommendedNextStep,
        patient: patientSummary(row),
        originProvider: providerSummary(row.originProvider),
        owner: caseOwner(row),
        ...(attention ? { attention } : {}),
        referrals,
        appointments,
        events: row.events.map(projectStaffCaseEvent),
      });
    }
    case 'ADMIN': {
      return CaseDetailAdminSchema.parse({
        ...base,
        ...fullStaffFields(row),
        pathway: row.pathway,
        screeningType: row.screeningType,
        resultCategory: row.resultCategory,
        resultSummaryApproved: row.resultSummaryApproved,
        recommendedNextStep: row.recommendedNextStep,
        patient: patientSummary(row),
        originProvider: providerSummary(row.originProvider),
        owner: caseOwner(row),
        ...(attention ? { attention } : {}),
        referrals,
        appointments,
        explanations: row.explanations.map(explanationDto),
        events: row.events.map(projectStaffCaseEvent),
      });
    }
  }
}

function fullStaffFields(row: CaseProjectionRecord) {
  const intake = row.evidence[0]?.details;
  const raw = intake && typeof intake === 'object' && !Array.isArray(intake) ? intake as Record<string, unknown> : {};
  const draft = ReviewDraftFieldsSchema.safeParse({
    resultCategoryCode: row.reviewDraftResultCategoryCode, nextStepCode: row.reviewDraftNextStepCode,
    urgencyLabel: row.reviewDraftUrgencyLabel, route: row.reviewRoute,
    ...(row.reviewDraftDoctorNote !== null ? { doctorNote: row.reviewDraftDoctorNote } : {}),
  });
  const draftHash = draft.success ? hashExplanationInput(draft.data) : null;
  const current = row.explanations.filter((item) => item.inputHash === draftHash && draftHash !== null);
  const approvedEN = current.some((item) => item.language === 'EN' && item.status === 'APPROVED');
  const approvedAR = current.some((item) => item.language === 'AR' && item.status === 'APPROVED');
  return {
    view: 'FULL' as const,
    intake: { resultCategory: row.resultCategory, preliminarySummary: typeof raw.preliminarySummary === 'string' ? raw.preliminarySummary : '', recommendedAction: typeof raw.recommendedAction === 'string' ? raw.recommendedAction : '', intakeUrgency: row.intakeUrgency },
    reviewDraft: { resultCategoryCode: row.reviewDraftResultCategoryCode, nextStepCode: row.reviewDraftNextStepCode, urgencyLabel: row.reviewDraftUrgencyLabel, route: row.reviewRoute === 'CONFIRMATION' || row.reviewRoute === 'REFERRAL' ? row.reviewRoute : null, doctorNote: row.reviewDraftDoctorNote, draftHash, complete: draft.success },
    approved: { resultSummaryApproved: row.resultSummaryApproved, recommendedNextStep: row.recommendedNextStep, urgencyLabel: row.urgencyLabel },
    reviewReadiness: { draftComplete: draft.success, explanationsGenerated: current.some((item) => item.language === 'EN') && current.some((item) => item.language === 'AR'), explanationsApprovedEN: approvedEN, explanationsApprovedAR: approvedAR, resultReviewedDispatched: row.events.some((event) => event.type === 'NOTIFICATION_SENT' && (event.payload as Record<string, unknown> | null)?.templateKey === 'result_reviewed') },
  };
}

export function projectPatientCaseListItem(row: CaseListProjectionRecord): CaseListItemPatient {
  return {
    id: row.id,
    state: row.state,
    urgencyLabel: row.urgencyLabel,
    closureReason: row.closureReason,
    notifiedAt: iso(row.notifiedAt),
    acknowledgedAt: iso(row.acknowledgedAt),
    understandingConfirmedAt: iso(row.understandingConfirmedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function projectPatientReferral(row: { id: string; toProvider: { name: string; nameAr?: string | null }; status: CaseProjectionRecord['referrals'][number]['status'] }) {
  return { id: row.id, toProvider: { name: row.toProvider.name, nameAr: row.toProvider.nameAr ?? null }, status: row.status };
}

export function projectPatientAppointment(row: CaseProjectionRecord['referrals'][number]['appointments'][number]) {
  return { id: row.id, scheduledAt: row.scheduledAt.toISOString(), status: row.status, location: row.location };
}

export function projectCaseListItem(row: CaseListProjectionRecord, attention?: { level: 'LOW' | 'MEDIUM' | 'HIGH'; score: number }): CaseListItem {
  return CaseListItemSchema.parse({
    id: row.id,
    state: row.state,
    urgencyLabel: row.urgencyLabel,
    owner: row.ownerUserId && row.ownerUser
      ? { kind: 'USER', userId: row.ownerUserId, name: row.ownerUser.name }
      : row.ownerQueueRole && row.ownerQueueProviderId
        ? { kind: 'QUEUE', role: row.ownerQueueRole, providerId: row.ownerQueueProviderId }
        : { kind: 'UNASSIGNED' },
    dueAt: iso(row.dueAt),
    escalationLevel: row.escalationLevel,
    escalatedAt: iso(row.escalatedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(attention ? { attention } : {}),
  });
}

export function projectReferralPacket(
  row: CaseProjectionRecord,
  referral: CaseProjectionRecord['referrals'][number],
): ReferralPacket {
  const approved = row.explanations.filter(
    (explanation) => explanation.status === 'APPROVED',
  );
  const explanation =
    latestExplanationFor(approved, row.patient.preferredLanguage) ??
    latestExplanationFor(approved, 'EN') ??
    (approved[0] ? explanationDto(approved[0]) : null);
  if (!explanation) {
    throw new Error('A receiving-provider referral packet requires an approved explanation.');
  }
  return ReferralPacketSchema.parse({
    view: 'REFERRAL_PACKET',
    referralId: referral.id,
    caseId: row.id,
    patient: patientSummary(row),
    referralReason: referral.reason ?? '',
    approvedExplanation: explanation,
    recommendedNextStep: row.recommendedNextStep,
    urgencyLabel: row.urgencyLabel,
    receivingProvider: providerSummary(referral.toProvider),
    status: referral.status,
    respondedAt: iso(referral.respondedAt),
    appointments: referral.appointments.map(appointmentSummary),
    updatedAt: referral.updatedAt.toISOString(),
  });
}

export function projectPatientCaseEvent(
  event: CaseProjectionRecord['events'][number],
  currentState: CaseState,
  closureReason: ClosureReason | null,
): CaseEventDtoPatient | null {
  const labelKey = patientEventLabelByType[event.type];
  if (!labelKey) return null;
  const patientCopy =
    currentState === 'CLOSED' && closureReason
      ? closureCopy[closureReason]
      : stateCopy[currentState];
  return CaseEventDtoPatientSchema.parse({
    id: event.id,
    labelKey,
    timestamp: event.createdAt.toISOString(),
    patientStatus: patientCopy.label,
  });
}

export function projectStaffCaseEvent(
  event: CaseProjectionRecord['events'][number],
): CaseEventDtoStaff {
  return CaseEventDtoStaffSchema.parse({
    id: event.id,
    type: event.type,
    fromState: event.fromState,
    toState: event.toState,
    actorType: event.actorType,
    actorId: event.actorId,
    actorName: event.actor?.name ?? null,
    createdAt: event.createdAt.toISOString(),
    payload: jsonObject(event.payload),
  });
}

function caseIdentity(row: CaseProjectionRecord) {
  return {
    id: row.id,
    state: row.state,
    intakeUrgency: row.intakeUrgency,
    urgencyLabel: row.urgencyLabel,
    dueAt: iso(row.dueAt),
    notifiedAt: iso(row.notifiedAt),
    acknowledgedAt: iso(row.acknowledgedAt),
    understandingConfirmedAt: iso(row.understandingConfirmedAt),
    escalationLevel: row.escalationLevel,
    escalatedAt: iso(row.escalatedAt),
    reassignmentCount: row.reassignmentCount,
    closureReason: row.closureReason,
    closedAt: iso(row.closedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function patientSummary(row: CaseProjectionRecord) {
  return {
    id: row.patient.id,
    name: row.patient.user.name,
    syntheticMrn: row.patient.syntheticMrn,
    dateOfBirth: row.patient.dateOfBirth.toISOString().slice(0, 10),
    preferredLanguage: row.patient.preferredLanguage,
    preferredChannel: row.patient.preferredChannel,
  };
}

function providerSummary(provider: CaseProjectionRecord['originProvider']) {
  return { id: provider.id, name: provider.name, type: provider.type };
}

function caseOwner(row: CaseProjectionRecord) {
  if (row.ownerUserId && row.ownerUser) {
    return { kind: 'USER' as const, userId: row.ownerUserId, name: row.ownerUser.name };
  }
  if (row.ownerQueueRole && row.ownerQueueProviderId) {
    return {
      kind: 'QUEUE' as const,
      role: row.ownerQueueRole,
      providerId: row.ownerQueueProviderId,
    };
  }
  return { kind: 'UNASSIGNED' as const };
}

function referralSummary(referral: CaseProjectionRecord['referrals'][number]) {
  return {
    id: referral.id,
    toProvider: providerSummary(referral.toProvider),
    status: referral.status,
    reason: referral.reason,
    respondedAt: iso(referral.respondedAt),
    rejectionReason: referral.rejectionReason,
    createdAt: referral.createdAt.toISOString(),
    updatedAt: referral.updatedAt.toISOString(),
  };
}

function appointmentSummary(
  appointment: CaseProjectionRecord['referrals'][number]['appointments'][number],
) {
  return {
    id: appointment.id,
    scheduledAt: appointment.scheduledAt.toISOString(),
    status: appointment.status,
    attendedAt: iso(appointment.attendedAt),
    location: appointment.location,
    delayReason: appointment.delayReason,
    updatedAt: appointment.updatedAt.toISOString(),
  };
}

function explanationDto(
  explanation: CaseProjectionRecord['explanations'][number],
) {
  let text = explanation.text;
  let doctorNote: string | null = null;
  try {
    const parsed = JSON.parse(explanation.text) as { sections?: { doctorNote?: unknown } };
    delete (parsed as { inputHash?: unknown }).inputHash;
    if (typeof parsed.sections?.doctorNote === 'string') {
      doctorNote = parsed.sections.doctorNote;
      delete parsed.sections.doctorNote;
      text = JSON.stringify(parsed);
    }
  } catch {
    // Historical rows may contain plain text rather than serialized template output.
  }
  return {
    id: explanation.id,
    language: explanation.language,
    text,
    source: explanation.source,
    status: explanation.status,
    approvedBy: explanation.approvedBy,
    approvedAt: iso(explanation.approvedAt),
    updatedAt: explanation.updatedAt.toISOString(),
    inputHash: explanation.inputHash,
    current: true,
    reviewNotice: explanation.language === 'AR' ? 'UNREVIEWED_TRANSLATION' : 'NONE',
    doctorNoteSection: doctorNote && isSafePatientDoctorNote(doctorNote)
      ? { label: 'Not translated', text: doctorNote }
      : null,
  };
}

function latestExplanationFor(
  explanations: CaseProjectionRecord['explanations'],
  language: Language,
) {
  const match = explanations.find((explanation) => explanation.language === language);
  return match ? explanationDto(match) : null;
}

function jsonObject(value: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (value === null || Array.isArray(value) || typeof value !== 'object') return null;
  return Object.fromEntries(Object.entries(value));
}

function iso(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}
