import {
  AttentionResponseSchema, CaseCursorPageSchema, CaseEventStaffCursorPageSchema, type CaseListItem, type ReferralPacket,
} from '@careloop/shared';
import { apiFetch } from './api';
import { loadCursorItems, ownerLabel } from './coordinator';
import { formatEnumLabel, formatStaffDubaiDateTime } from './doctor-case';

type WorkflowSummary = Pick<CaseListItem, 'state' | 'owner' | 'dueAt'>;

export function describeWorkflowSummary(data: WorkflowSummary): string {
  return `State ${formatEnumLabel(data.state)}. Owner ${data.state === 'CLOSED' ? 'none' : ownerLabel(data.owner)}. ${data.dueAt
    ? `Due ${formatStaffDubaiDateTime(data.dueAt)} (Asia/Dubai).` : 'No due date.'}`;
}

export function loadWorkflowAttention(path: string, signal?: AbortSignal) {
  return apiFetch(`${path}/attention`, { schema: AttentionResponseSchema, cache: 'no-store', signal });
}

export function loadWorkflowEvents(path: string, signal?: AbortSignal) {
  return loadCursorItems((query) => apiFetch(`${path}/events?${query}`, {
    schema: CaseEventStaffCursorPageSchema, cache: 'no-store', signal,
  }));
}

export async function loadPacketWorkflow(packet: ReferralPacket, signal?: AbortSignal) {
  const path = `/api/v1/cases/${encodeURIComponent(packet.caseId)}`;
  const [summary, attention, events] = await Promise.all([
    findPacketSummary(packet, signal).catch(() => null),
    loadWorkflowAttention(path, signal).catch(() => null),
    loadWorkflowEvents(path, signal).catch(() => null),
  ]);
  return { summary, attention, events };
}

async function findPacketSummary(packet: ReferralPacket, signal?: AbortSignal): Promise<CaseListItem | null> {
  // The packet omits workflow state, owner and deadline. The staff list already exposes these for visible packets.
  const query = new URLSearchParams({
    limit: '100', updatedSince: packet.updatedAt,
  });
  do {
    const page = await apiFetch(`/api/v1/cases?${query}`, { schema: CaseCursorPageSchema, cache: 'no-store', signal });
    const found = page.items.find((item) => item.id === packet.caseId);
    if (found) return found;
    if (!page.nextCursor) return null;
    query.set('cursor', page.nextCursor);
  } while (true);
}
