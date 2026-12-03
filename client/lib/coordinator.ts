import {
  CaseDetailCoordinatorSchema, ContactAttemptRequestSchema, DemoClockDtoSchema,
  ProviderStaffCursorPageSchema, ReferralPacketSchema, type AttentionQueuePage, type CaseDetailCoordinator,
  type CaseOwner, type CaseState, type DemoClockDto, type EscalationLevel,
  type ProviderStaffDto,
} from '@careloop/shared';
import { z } from 'zod';
import { apiFetch } from './api';
import { formatEnumLabel } from './doctor-case';

export const CoordinatorCaseSchema = z.discriminatedUnion('view', [
  CaseDetailCoordinatorSchema, ReferralPacketSchema,
]);
export type CoordinatorCase = z.infer<typeof CoordinatorCaseSchema>;
export const queueFilters = {
  All: {},
  'Needs attention': { minLevel: 'MEDIUM' },
  Escalated: { minEscalation: 'LEVEL_1' },
} as const;
export type QueueFilter = keyof typeof queueFilters;

export function matchesQueueFilter(
  item: Pick<AttentionQueuePage['items'][number], 'attentionLevel' | 'escalationLevel'>,
  filter: QueueFilter,
): boolean {
  if (filter === 'Needs attention') return item.attentionLevel !== 'LOW';
  if (filter === 'Escalated') return item.escalationLevel !== 'LEVEL_0';
  return true;
}

export function coordinatorNow(clock: DemoClockDto | null, localNow: string): string {
  return clock?.isSimulated ? clock.now : localNow;
}

export function loadDemoClock(signal?: AbortSignal) {
  return apiFetch('/api/v1/demo/clock', {
    schema: DemoClockDtoSchema, cache: 'no-store', signal, skipAuthRedirect: true,
  }).catch(() => null);
}

export function ownerLabel(owner: CaseOwner): string {
  if (owner.kind === 'USER') return owner.name;
  if (owner.kind === 'QUEUE') return `${formatEnumLabel(owner.role)} queue`;
  return 'Unassigned';
}

export function requiresResolutionDelayReason(overdueBy: number): boolean {
  return overdueBy > 0;
}

export function coordinatorMayResolve(level: EscalationLevel): boolean {
  return level === 'LEVEL_1';
}

export function eligibleOwners(staff: readonly ProviderStaffDto[], state: CaseState) {
  const role = ['NEW', 'CONFIRMATION_PENDING', 'CARE_STARTED'].includes(state) ? 'DOCTOR' : 'COORDINATOR';
  return staff.filter((person) => person.role === role);
}

type OwnerContext = Pick<CaseDetailCoordinator, 'state' | 'owner' | 'referrals' | 'originProvider'>;

export function taskProviderId(data: OwnerContext): string {
  if (data.owner.kind === 'QUEUE') return data.owner.providerId;
  const referral = data.referrals.find((item) => item.status !== 'SUPERSEDED');
  if (referral && (['REFERRAL_ACCEPTED', 'APPOINTMENT_SCHEDULED', 'CARE_STARTED'].includes(data.state)
    || (data.state === 'REFERRAL_PENDING' && referral.status === 'PENDING'))) {
    return referral.toProvider.id;
  }
  return data.originProvider.id;
}

export function buildContactAttemptBody(fields: {
  channel: string; outcome: string; notes: string; delayReason: string;
}) {
  return ContactAttemptRequestSchema.safeParse({
    channel: fields.channel,
    outcome: fields.outcome,
    ...(fields.notes.trim() && { notes: fields.notes.trim() }),
    ...(fields.delayReason && { delayReason: fields.delayReason }),
  });
}

export async function loadCursorItems<T>(
  load: (query: URLSearchParams) => Promise<{ items: T[]; nextCursor: string | null }>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const page = await load(query);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

export async function loadEligibleOwners(data: OwnerContext, signal?: AbortSignal) {
  if (data.state === 'CLOSED') return [];
  const staffAt = (provider: string) => loadCursorItems((query) => apiFetch(
    `/api/v1/providers/${provider}/staff?${query}`,
    { schema: ProviderStaffCursorPageSchema, cache: 'no-store', signal },
  ));
  const provider = taskProviderId(data);
  const staff = await staffAt(provider);
  const owner = data.owner;
  if (owner.kind === 'USER' && !staff.some((person) => person.id === owner.userId)) {
    // The DTO does not include a user's provider. Check their membership in the other case providers.
    const candidates = new Set([data.originProvider.id, ...data.referrals.map((referral) => referral.toProvider.id)]);
    candidates.delete(provider);
    for (const candidate of candidates) {
      const members = await staffAt(candidate);
      if (members.some((person) => person.id === owner.userId)) return eligibleOwners(members, data.state);
    }
    return null;
  }
  return eligibleOwners(staff, data.state);
}
