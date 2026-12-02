import type { ApiErrorCode, CaseListItem, CaseState, ReferralPacket, Urgency } from '@careloop/shared';
import { getApiErrorCategory } from './patient-portal';

export type DoctorWorklistTab = 'needs-review' | 'in-progress' | 'closed';

export const CASE_STATE_LABELS: Record<CaseState, string> = {
  NEW: 'New',
  CLINICIAN_REVIEWED: 'Clinician Reviewed',
  CONFIRMATION_PENDING: 'Confirmation Pending',
  REFERRAL_PENDING: 'Referral Pending',
  REFERRAL_ACCEPTED: 'Referral Accepted',
  APPOINTMENT_SCHEDULED: 'Appointment Scheduled',
  CARE_STARTED: 'Care Started',
  CLOSED: 'Closed',
};

export function getWorklistTab(state: CaseState): DoctorWorklistTab {
  if (state === 'NEW') return 'needs-review';
  if (state === 'CLOSED') return 'closed';
  return 'in-progress';
}

export function sortWorklist<T extends Pick<CaseListItem, 'id' | 'dueAt' | 'attention'>>(
  cases: readonly T[],
): T[] {
  return [...cases].sort((a, b) => {
    const scoreDifference = (b.attention?.score ?? 0) - (a.attention?.score ?? 0);
    if (scoreDifference) return scoreDifference;
    if (a.dueAt === null && b.dueAt !== null) return 1;
    if (b.dueAt === null && a.dueAt !== null) return -1;
    if (a.dueAt !== null && b.dueAt !== null) {
      const dueDifference = Date.parse(a.dueAt) - Date.parse(b.dueAt);
      if (dueDifference) return dueDifference;
    }
    return a.id.localeCompare(b.id);
  });
}

function relativeDuration(milliseconds: number): string {
  const minutes = Math.max(1, Math.round(Math.abs(milliseconds) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'}`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function formatDueTime({ state, dueAt }: Pick<CaseListItem, 'state' | 'dueAt'>, now: string): { relative: string; overdue: boolean; dubai: string | null } {
  if (state === 'CLOSED' || !dueAt) return { relative: 'No due date', overdue: false, dubai: null };
  const overdue = Date.parse(dueAt) < Date.parse(now);
  const relative = `${overdue ? 'Overdue by' : 'Due in'} ${relativeDuration(Date.parse(dueAt) - Date.parse(now))}`;
  const dubai = new Intl.DateTimeFormat('en-GB-u-nu-latn', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai', numberingSystem: 'latn',
  }).format(new Date(dueAt));
  return { relative, overdue, dubai };
}

export type DoctorErrorMessage = 'access' | 'missing' | 'conflict' | 'validation' | 'session' | 'rate-limit' | 'network' | 'generic';
export function getDoctorErrorMessage(code: ApiErrorCode | 'NETWORK_ERROR' | null, status: number): DoctorErrorMessage {
  return getApiErrorCategory(code, status);
}

export function filterWorklist<T extends { id: string; patient: { displayName?: string; name?: string; syntheticMrn: string }; urgencyLabel: Urgency | null }>(
  items: readonly T[], urgency: Urgency | 'ALL', search: string,
): T[] {
  const needle = search.trim().toLocaleLowerCase();
  return items.filter((item) => (urgency === 'ALL' || item.urgencyLabel === urgency)
    && (!needle || item.id.toLocaleLowerCase().includes(needle)
      || (item.patient.displayName ?? item.patient.name ?? '').toLocaleLowerCase().includes(needle)
      || item.patient.syntheticMrn.toLocaleLowerCase().includes(needle)));
}

export function filterIncomingReferrals(
  packets: readonly ReferralPacket[],
  urgency: Urgency | 'ALL',
  search: string,
): ReferralPacket[] {
  const needle = search.trim().toLocaleLowerCase();
  return packets.filter(
    (packet) =>
      (urgency === 'ALL' || packet.urgencyLabel === urgency) &&
      (!needle ||
        packet.caseId.toLocaleLowerCase().includes(needle) ||
        packet.patient.name.toLocaleLowerCase().includes(needle) ||
        packet.patient.syntheticMrn.toLocaleLowerCase().includes(needle) ||
        packet.receivingProvider.name.toLocaleLowerCase().includes(needle)),
  );
}

export function sortIncomingReferrals(
  packets: readonly ReferralPacket[],
): ReferralPacket[] {
  return [...packets].sort((a, b) => {
    if (a.urgencyLabel !== b.urgencyLabel) {
      return a.urgencyLabel === 'URGENT' ? -1 : 1;
    }
    const updatedDiff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    if (updatedDiff) return updatedDiff;
    return a.caseId.localeCompare(b.caseId);
  });
}
