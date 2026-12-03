import {
  AttentionLevelSchema, CaseStateSchema, ClosureReasonSchema, EscalationLevelSchema,
  type AttentionQueuePage, type CaseDetailAdmin, type CaseListItem,
} from '@careloop/shared';

export type AdminSummaryCase = Pick<CaseListItem, 'id' | 'state' | 'urgencyLabel' | 'owner' | 'escalationLevel' | 'attention'>
  & Partial<Pick<CaseDetailAdmin, 'closureReason' | 'intakeUrgency'>>;
type SummaryAttention = Pick<AttentionQueuePage['items'][number], 'caseId' | 'attentionLevel'>;

function zeroCounts<T extends string>(keys: readonly T[]) {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<T, number>;
}

export function summarizeCases(items: readonly AdminSummaryCase[], attentionItems: readonly SummaryAttention[]) {
  const states = zeroCounts(CaseStateSchema.options);
  const closureReasons = zeroCounts([...ClosureReasonSchema.options, 'UNKNOWN'] as const);
  const attentionLevels = zeroCounts([...AttentionLevelSchema.options, 'UNKNOWN'] as const);
  const escalationLevels = zeroCounts(EscalationLevelSchema.options);
  const attentionById = new Map(attentionItems.map((item) => [item.caseId, item.attentionLevel]));
  let urgent = 0;
  let unassigned = 0;
  for (const item of items) {
    states[item.state]++;
    if (item.state === 'CLOSED') {
      closureReasons[item.closureReason ?? 'UNKNOWN']++;
      continue;
    }
    if ((item.urgencyLabel ?? item.intakeUrgency) === 'URGENT') urgent++;
    if (item.owner.kind === 'UNASSIGNED') unassigned++;
    attentionLevels[attentionById.get(item.id) ?? item.attention?.level ?? 'UNKNOWN']++;
    escalationLevels[item.escalationLevel]++;
  }
  return { total: items.length, open: items.length - states.CLOSED, closed: states.CLOSED,
    urgent, unassigned, states, closureReasons, attentionLevels, escalationLevels };
}

export async function loadAdminPages<T>(
  load: (query: URLSearchParams) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
  const query = new URLSearchParams({ limit: '100' });
  const items: T[] = [];
  for (let page = 0; page < 10; page++) {
    const result = await load(query);
    items.push(...result.items);
    if (!result.nextCursor) return { items, capped: false };
    query.set('cursor', result.nextCursor);
  }
  return { items, capped: true };
}
