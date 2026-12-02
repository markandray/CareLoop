import type { CaseState } from '@careloop/shared';

export const SECTION_UNAVAILABLE_MESSAGE = 'This section could not load.';
export const CLOSED_ATTENTION_MESSAGE = 'Closed: no attention needed';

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
  return new Intl.DateTimeFormat('en-GB-u-nu-latn', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dubai',
    numberingSystem: 'latn',
  }).format(new Date(value));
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
