'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DemoClockDto } from '@careloop/shared';
import { AdminClockPanel, loadAdminClock } from '../../components/AdminClockPanel';
import { ShellLayout } from '../../components/ShellLayout';
import { AttentionBadge, Card, EmptyState, ErrorBanner, Spinner, StateBadge, Table } from '../../components/ui';
import { loadAdminDashboard } from '../../lib/admin-dashboard';
import { formatEnumLabel, formatStaffDubaiDateTime } from '../../lib/doctor-case';
import { ownerLabel } from '../../lib/coordinator';
import { reviewErrorMessage } from '../../lib/doctor-review';
import { RoleGuard } from '../../lib/session';

function Counts({ title, counts, total }: { title: string; counts: Record<string, number>; total?: number }) {
  return <Card title={title} headingLevel={2}>
    <ul className="space-y-2 text-sm">
      {Object.entries(counts).map(([label, count]) => <li key={label}>
        <div className="flex justify-between gap-3">
          <span>{label === 'UNKNOWN' ? 'Unknown' : formatEnumLabel(label)}</span>
          <strong>{count}</strong>
        </div>
        {total !== undefined && <div aria-hidden="true" className="mt-1 h-2 rounded bg-slate-100">
          <div className="h-full rounded bg-teal-700" style={{ width: `${total ? count / total * 100 : 0}%` }} />
        </div>}
      </li>)}
    </ul>
  </Card>;
}

function AdminAttentionTable({ rows }: { rows: Awaited<ReturnType<typeof loadAdminDashboard>>['topAttention'] }) {
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Cases needing attention</h2>
    <p className="text-sm">Operational workflow rule, not a clinical risk assessment.</p>
    {rows.length ? <Table headers={['Case ID', 'State', 'Urgency', 'Owner', 'Due time (Asia/Dubai)', 'Attention', 'Escalation', 'Suggested action']}>
      {rows.map((row) => <tr key={row.caseId}>
        <td className="px-4 py-3"><Link className="font-semibold text-teal-900 underline"
          href={`/admin/cases/${encodeURIComponent(row.caseId)}`}>{row.caseId}</Link></td>
        <td className="px-4 py-3"><StateBadge state={row.state} /></td>
        <td className="px-4 py-3">{row.urgency ? formatEnumLabel(row.urgency) : 'Unavailable'}</td>
        <td className="px-4 py-3"><bdi>{row.owner ? ownerLabel(row.owner) : 'Unavailable'}</bdi></td>
        <td className="px-4 py-3">
          {row.dueAt ? <time dateTime={row.dueAt}>{formatStaffDubaiDateTime(row.dueAt)}</time> : 'No due date'}
          {row.overdueBy > 0 && <span className="block font-semibold text-rose-800">Overdue</span>}
        </td>
        <td className="px-4 py-3"><AttentionBadge level={row.attentionLevel} score={row.score} /></td>
        <td className="px-4 py-3">{row.escalationLevel}</td>
        <td className="px-4 py-3">{row.suggestedAction}</td>
      </tr>)}
    </Table> : <EmptyState title="No open cases in the attention list" />}
  </section>;
}

function AdminDashboard() {
  const [clock, setClock] = useState<DemoClockDto | null>(null);
  const [clockError, setClockError] = useState<unknown>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof loadAdminDashboard>> | null>(null);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(async (supersede = true) => {
    if (!supersede && request.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    await Promise.all([
      loadAdminClock(signal).then((value) => {
        if (signal.aborted) return;
        setClock(value);
        setClockError(null);
      }).catch((failure: unknown) => {
        if (signal.aborted) return;
        setClock(null);
        setClockError(failure);
      }),
      loadAdminDashboard(signal).then((value) => {
        if (signal.aborted) return;
        setData(value);
        setError('');
      }).catch((failure: unknown) => {
        if (!signal.aborted) setError(reviewErrorMessage(failure));
      }),
    ]);
    if (request.current === controller) request.current = null;
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(false), 30000);
    return () => {
      clearInterval(timer);
      request.current?.abort();
    };
  }, [refresh]);

  const summary = data?.summary;
  return <ShellLayout>
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Administration</h1>
      <AdminClockPanel clock={clock} readError={clockError} refresh={refresh} />
      {error && <ErrorBanner message={error} />}
      {!data && !error && <Spinner label="Loading admin metrics" />}
      {data && summary && <>
        <p className="text-sm">Updated <time dateTime={data.updatedAt}>{formatStaffDubaiDateTime(data.updatedAt)} (Asia/Dubai)</time></p>
        {data.casesCapped && <p>Showing the first 1000 cases</p>}
        {data.attentionCapped && <p>Showing the first 1000 cases from the attention list</p>}
        {data.incomplete && <p>Some case details could not load. Urgent counts may be incomplete.</p>}
        <Counts title="Case totals" counts={{ Total: summary.total, Open: summary.open, Closed: summary.closed,
          'Urgent open': summary.urgent, 'Unassigned open': summary.unassigned }} />
        <div className="grid gap-4 md:grid-cols-2">
          <Counts title="Workflow states" counts={summary.states} total={summary.total} />
          <Counts title="Closed by reason" counts={summary.closureReasons} />
          <Counts title="Open by attention level" counts={summary.attentionLevels} />
          <Counts title="Open by escalation level" counts={summary.escalationLevels} />
        </div>
        <AdminAttentionTable rows={data.topAttention} />
      </>}
    </div>
  </ShellLayout>;
}

export default function AdminPage() {
  return <RoleGuard allowedRole="ADMIN"><AdminDashboard /></RoleGuard>;
}
