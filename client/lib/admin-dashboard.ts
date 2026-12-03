import {
  AttentionQueuePageSchema, CaseCursorPageSchema, CaseDetailAdminSchema,
  type CaseDetailAdmin,
} from '@careloop/shared';
import { apiFetch } from './api';
import { loadAdminPages, summarizeCases } from './admin-summary';

export async function loadAdminDashboard(signal: AbortSignal) {
  const options = { cache: 'no-store', signal } as const;
  const [cases, attention] = await Promise.all([
    loadAdminPages((query) => apiFetch(`/api/v1/cases?${query}`, { ...options, schema: CaseCursorPageSchema })),
    loadAdminPages((query) => apiFetch(`/api/v1/attention/cases?${query}`, { ...options, schema: AttentionQueuePageSchema })),
  ]);
  // The API orders the attention queue by score, due date, then case ID.
  const topAttention = attention.items.slice(0, 10);
  const rows = new Map(cases.items.map((item) => [item.id, item]));
  const detailIds = new Set([
    ...cases.items.filter((item) => item.state === 'CLOSED' || (item.state === 'NEW' && !item.urgencyLabel)).map((item) => item.id),
    ...topAttention.filter((item) => !rows.has(item.caseId)).map((item) => item.caseId),
  ]);
  const details = new Map<string, CaseDetailAdmin>();
  const ids = [...detailIds];
  let incomplete = false;
  // The list omits closure reasons and intake urgency. Limit concurrent audited detail reads.
  for (let index = 0; index < ids.length; index += 10) {
    signal.throwIfAborted();
    await Promise.all(ids.slice(index, index + 10).map(async (id) => {
      try {
        details.set(id, await apiFetch(`/api/v1/cases/${encodeURIComponent(id)}`, { ...options, schema: CaseDetailAdminSchema }));
      } catch {
        incomplete = true;
      }
    }));
  }
  signal.throwIfAborted();
  const items = cases.items.map((item) => {
    const detail = details.get(item.id);
    return detail ? { ...item, closureReason: detail.closureReason, intakeUrgency: detail.intakeUrgency } : item;
  });
  return {
    summary: summarizeCases(items, attention.items),
    casesCapped: cases.capped,
    attentionCapped: attention.capped,
    incomplete,
    updatedAt: new Date(performance.timeOrigin + performance.now()).toISOString(),
    topAttention: topAttention.map((item) => {
      const detail = details.get(item.caseId);
      const row = rows.get(item.caseId) ?? detail;
      return { ...item, owner: row?.owner, urgency: row?.urgencyLabel ?? detail?.intakeUrgency };
    }),
  };
}
