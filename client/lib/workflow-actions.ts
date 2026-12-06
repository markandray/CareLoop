import { ApiError } from './api';
import { RecordAttendanceRequestSchema, transitionMatrix, type AvailableTransition, type AppointmentStatus, type CaseState, type EscalationLevel, type ReferralStatus, type Role } from '@careloop/shared';

export function buildAttendanceBody(status: string, delayReason = '', note = '') {
  return RecordAttendanceRequestSchema.safeParse(status === 'ATTENDED' ? { status } : {
    status, delayReason, ...(note.trim() && { note: note.trim() }),
  });
}

type ReceivingActionContext = {
  role: Role;
  actorProviderId: string | null;
  receivingProviderId: string;
  state: CaseState;
  referralStatus: ReferralStatus;
};

export function mayRejectReferral(context: ReceivingActionContext): boolean {
  return (context.role === 'DOCTOR' || context.role === 'COORDINATOR')
    && context.actorProviderId === context.receivingProviderId
    && context.state === 'REFERRAL_PENDING' && context.referralStatus === 'PENDING';
}

export function mayRecordAttendance(context: ReceivingActionContext, status: AppointmentStatus): boolean {
  return context.role === 'COORDINATOR' && context.actorProviderId === context.receivingProviderId
    && context.state === 'APPOINTMENT_SCHEDULED' && context.referralStatus === 'ACCEPTED'
    && status === 'SCHEDULED';
}

export function mayResolveEscalation(role: Role, state: CaseState, level: EscalationLevel): boolean {
  return state !== 'CLOSED' && level !== 'LEVEL_0'
    && (role === 'DOCTOR' || (role === 'COORDINATOR' && level === 'LEVEL_1'));
}

export function maySubmitTransition(entry: Pick<AvailableTransition, 'transitionKey' | 'allowed'>, state: CaseState, role: Role): boolean {
  const definition = transitionMatrix.find((row) => row.key === entry.transitionKey);
  return entry.allowed && definition?.from === state && definition.allowedRoles.some((allowedRole) => allowedRole === role);
}

export function mayRequestTransitionConsent(error: unknown, providerId: string | undefined, isOriginProvider: boolean): boolean {
  return error instanceof ApiError && error.code === 'CONSENT_REQUIRED' && Boolean(providerId) && isOriginProvider;
}
