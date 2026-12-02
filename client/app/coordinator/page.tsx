'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AttentionQueuePageSchema, CaseCursorPageSchema, NotificationCursorPageSchema,
  type AttentionQueuePage, type NotificationDto,
} from '@careloop/shared';
import { ShellLayout } from '../../components/ShellLayout';
import { AttentionBadge, Button, Card, EmptyState, Spinner, StateBadge, Table } from '../../components/ui';
import { apiFetch, ApiError } from '../../lib/api';
import {
  CoordinatorCaseSchema, coordinatorNow, loadCursorItems, loadDemoClock,
  matchesQueueFilter, ownerLabel, queueFilters, type QueueFilter,
} from '../../lib/coordinator';
import { formatEnumLabel, formatStaffDubaiDateTime } from '../../lib/doctor-case';
import { reviewErrorMessage } from '../../lib/doctor-review';
import { formatDueTime } from '../../lib/doctor-worklist';
import { RoleGuard } from '../../lib/session';

type QueueRow = AttentionQueuePage['items'][number] & {
  patient?: { name: string; syntheticMrn: string };
  urgency?: string | null;
  owner?: string;
};

async function loadQueue(filter: QueueFilter, pageCount: number, signal: AbortSignal) {
  const clockPromise = loadDemoClock(signal);
  const items = new Map<string, QueueRow>();
  let cursor: string | null = null;
  let snapshotTime = "";
  let caseList: Promise<Map<string, string>> | undefined;
  function loadCaseOwners() {
    caseList ??= loadCursorItems((query) => apiFetch(`/api/v1/cases?${query}`, {
      schema: CaseCursorPageSchema, cache: 'no-store', signal,
    })).then((cases) => new Map(cases.map((item) => [item.id, ownerLabel(item.owner)])))
      .catch(() => new Map<string, string>());
    return caseList;
  }
  for (let index = 0; index < pageCount; index++) {
    const query = new URLSearchParams(queueFilters[filter]);
    if (cursor) query.set('cursor', cursor);
    const page: AttentionQueuePage = await apiFetch(`/api/v1/attention/cases?${query}`, {
      schema: AttentionQueuePageSchema, cache: 'no-store', signal,
    });
    snapshotTime = page.updatedAt;
    const rows = await Promise.all(page.items.filter((item) => matchesQueueFilter(item, filter)).map(async (item) => {
      // The attention response contains workflow metrics only. Read identity from the scoped case view.
      try {
        const data = await apiFetch(`/api/v1/cases/${encodeURIComponent(item.caseId)}`, {
          schema: CoordinatorCaseSchema, cache: 'no-store', signal,
        });
        return { ...item, patient: data.patient,
          urgency: data.view === 'FULL' ? data.urgencyLabel ?? data.intakeUrgency : data.urgencyLabel,
          owner: data.view === 'FULL' ? ownerLabel(data.owner) : (await loadCaseOwners()).get(item.caseId) };
      } catch {
        return item;
      }
    }));
    for (const row of rows) items.set(row.caseId, row);
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  const updatedAt = new Date(performance.timeOrigin + performance.now()).toISOString();
  return { items: [...items.values()], cursor, updatedAt, now: coordinatorNow(await clockPromise, snapshotTime || updatedAt) };
}

function CoordinatorDashboard() {
  const [filter, setFilter] = useState<QueueFilter>('All');
  const [pageCount, setPageCount] = useState(1);
  const [queue, setQueue] = useState<Awaited<ReturnType<typeof loadQueue>> | null>(null);
  const [queueError, setQueueError] = useState('');
  const [updates, setUpdates] = useState<NotificationDto[] | null>(null);
  const [updatesError, setUpdatesError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [dispatching, setDispatching] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const loadUpdates = useCallback(async (signal: AbortSignal) => {
    try {
      const items = await loadCursorItems((query) => apiFetch(`/api/v1/notifications?${query}`, {
        schema: NotificationCursorPageSchema, cache: 'no-store', signal,
      }));
      if (!signal.aborted) {
        setUpdates(items.filter((item) => item.templateKey === 'result_reviewed' && item.status === 'QUEUED'));
        setUpdatesError('');
      }
    } catch (error) {
      if (!signal.aborted) setUpdatesError(reviewErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      setLoading(true);
      try {
        const next = await loadQueue(filter, pageCount, controller.signal);
        if (!controller.signal.aborted) {
          setQueue(next);
          setQueueError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) setQueueError(reviewErrorMessage(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
        running = false;
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [filter, pageCount, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    void loadUpdates(controller.signal);
    return () => controller.abort();
  }, [loadUpdates, refresh]);

  async function dispatch(item: NotificationDto) {
    setDispatching(item.id);
    setMessage('');
    try {
      await apiFetch(`/api/v1/notifications/${item.id}/dispatch`, { method: 'POST', body: { channel: item.channel } });
      setUpdates((current) => current?.filter((update) => update.id !== item.id) ?? null);
      setMessage(`Update sent for ${item.caseId}.`);
      setRefresh((value) => value + 1);
    } catch (error) {
      setMessage(`${item.caseId} · ${reviewErrorMessage(error, 'dispatch')}`);
      if (error instanceof ApiError && error.status === 409) setRefresh((value) => value + 1);
    } finally {
      setDispatching(null);
    }
  }

  return (
    <ShellLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Care coordination</h1>
        <Card title="Operational attention queue" headingLevel={2}>
          <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Queue filters" role="group">
            {(Object.keys(queueFilters) as QueueFilter[]).map((option) => (
              <Button key={option} type="button" size="sm" variant={option === filter ? 'primary' : 'outline'}
                aria-pressed={option === filter} onClick={() => {
                  if (option === filter) return;
                  setQueue(null);
                  setQueueError('');
                  setLoading(true);
                  setPageCount(1);
                  setFilter(option);
                }}>{option}</Button>
            ))}
          </div>
          <p className="mb-2 text-sm">Operational workflow rule, not a clinical risk assessment.</p>
          <p className="mb-4 text-xs text-slate-600" role="status">
            {queue && <>Last updated <time dateTime={queue.updatedAt}>{formatStaffDubaiDateTime(queue.updatedAt)} (Asia/Dubai)</time></>}
          </p>
          {queueError && <p role="alert" className="mb-3 text-sm">{queueError} <Button type="button" size="sm" onClick={() => setRefresh((value) => value + 1)}>Retry</Button></p>}
          {loading && !queue && <Spinner label="Loading coordination queue…" />}
          {queue?.items.length ? (
            <Table headers={['Case ID', 'Patient', 'State', 'Urgency', 'Owner', 'Due time (Dubai)', 'Attention', 'Escalation', 'Suggested action']}>
              {queue.items.map((item) => {
                const due = formatDueTime(item, queue.now);
                return (
                  <tr key={item.caseId} className="align-top">
                    <td className="p-3"><Link className="font-semibold text-teal-800 underline" href={`/coordinator/cases/${item.caseId}`}>{item.caseId}</Link></td>
                    <td className="p-3">{item.patient ? <><bdi>{item.patient.name}</bdi><br />MRN <bdi>{item.patient.syntheticMrn}</bdi></> : 'Unavailable'}</td>
                    <td className="p-3"><StateBadge state={item.state} /></td>
                    <td className="p-3">{item.urgency ? formatEnumLabel(item.urgency) : 'Unavailable'}</td>
                    <td className="p-3"><bdi>{item.owner ?? 'Unavailable'}</bdi></td>
                    <td className="p-3">{due.dubai && <><time dateTime={item.dueAt ?? undefined}>{due.dubai}</time><br /></>}<span className={due.overdue ? 'font-semibold text-rose-800' : ''}>{due.relative}</span></td>
                    <td className="p-3"><AttentionBadge level={item.attentionLevel} score={item.score} />
                      <details className="mt-2">
                        <summary className="cursor-pointer">Reasons ({item.reasons.length})</summary>
                        {item.reasons.length ? <ul className="list-disc ps-4">
                          {item.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}
                        </ul> : <p>No active reasons.</p>}
                      </details>
                    </td>
                    <td className="p-3">{formatEnumLabel(item.escalationLevel)}</td>
                    <td className="p-3 min-w-40">{item.suggestedAction}</td>
                  </tr>
                );
              })}
            </Table>
          ) : queue && <EmptyState title="No cases match this filter" />}
          {queue?.cursor && <Button type="button" variant="outline" className="mt-4" loading={loading}
            onClick={() => setPageCount((value) => value + 1)}>Load more</Button>}
        </Card>
        <Card title="Updates to send" headingLevel={2}>
          <p className="mb-2 text-sm" role="status">{message}</p>
          {updatesError && <p role="alert" className="mb-3 text-sm">{updatesError} <Button type="button" size="sm" onClick={() => setRefresh((value) => value + 1)}>Retry</Button></p>}
          {!updates && !updatesError && <Spinner label="Loading updates…" />}
          {updates?.length ? <ul className="space-y-3">
            {updates.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3">
              <Link className="font-semibold text-teal-800 underline" href={`/coordinator/cases/${item.caseId}`}>{item.caseId}</Link>
              <span>{formatEnumLabel(item.channel)}</span>
              <Button type="button" size="sm" loading={dispatching === item.id} disabled={dispatching !== null}
                aria-label={`Dispatch update for ${item.caseId}`} onClick={() => void dispatch(item)}>Dispatch</Button>
            </li>)}
          </ul> : updates && <EmptyState title="No queued result updates" />}
        </Card>
      </div>
    </ShellLayout>
  );
}

export default function CoordinatorPage() {
  return <RoleGuard allowedRole="COORDINATOR"><CoordinatorDashboard /></RoleGuard>;
}
