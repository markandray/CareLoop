import type {
  AppointmentSummary,
  CaseDetailDoctor,
  CaseState,
  CaseViewResponse,
  ReferralPacket,
} from '@careloop/shared';

import { convertDubaiDateTime } from './dubai-datetime';

export type DoctorCaseScreenMode = 'FULL' | 'REFERRAL_PACKET';

export function getDoctorCaseViewMode(
  data: Pick<CaseViewResponse, 'view'> | Pick<CaseDetailDoctor, 'view'> | Pick<ReferralPacket, 'view'>,
): DoctorCaseScreenMode {
  return data.view === 'REFERRAL_PACKET' ? 'REFERRAL_PACKET' : 'FULL';
}

export function formatReferralAppointmentSummary(
  appointments: readonly AppointmentSummary[],
): string {
  if (!appointments.length) return 'No appointments scheduled';
  const sorted = [...appointments].sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  const preferred = sorted.find((item) => item.status === 'SCHEDULED') ?? sorted[0];
  if (!preferred) return 'No appointments scheduled';
  const formattedDate = `${formatStaffDubaiDateTime(preferred.scheduledAt)} (Asia/Dubai)`;
  return preferred.location
    ? `${preferred.status} · ${formattedDate} · ${preferred.location}`
    : `${preferred.status} · ${formattedDate}`;
}

export const SECTION_UNAVAILABLE_MESSAGE = 'This section could not load.';
export const CLOSED_ATTENTION_MESSAGE = 'Closed: no attention needed';
export const NOT_PROVIDED_TEXT = 'Not provided';

export function textOrNotProvided(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : NOT_PROVIDED_TEXT;
}

export function getIntakeDisplayFields(intake: CaseDetailDoctor['intake']): {
  resultCategory: string;
  preliminarySummary: string;
  recommendedAction: string;
  intakeUrgency: string;
} {
  return {
    resultCategory: textOrNotProvided(intake.resultCategory),
    preliminarySummary: textOrNotProvided(intake.preliminarySummary),
    recommendedAction: textOrNotProvided(intake.recommendedAction),
    intakeUrgency: textOrNotProvided(intake.intakeUrgency),
  };
}

export function getClosedCaseAttentionMessage(state: CaseState): string | null {
  return state === 'CLOSED' ? CLOSED_ATTENTION_MESSAGE : null;
}

export function formatEnumLabel(value: string): string {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatStaffDubaiDateTime(value: string): string {
  const local = convertDubaiDateTime(value, 'toLocal');
  if (!local) return NOT_PROVIDED_TEXT;
  return new Intl.DateTimeFormat('en-GB-u-nu-latn', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
    numberingSystem: 'latn',
  }).format(new Date(`${local}:00Z`));
}

export function formatRecordEntries(
  record: Record<string, unknown> | null | undefined,
): Array<{ label: string; value: string }> {
  if (!record) return [];
  return Object.entries(record).map(([key, raw]) => ({
    label: key.replace(/([A-Z])/g, ' $1').trim(),
    value:
      raw === null || raw === undefined
        ? 'Not provided'
        : ['string', 'number', 'boolean'].includes(typeof raw)
          ? String(raw)
          : 'Structured detail',
  }));
}
