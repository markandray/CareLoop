'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  AppointmentCursorPageSchema, ContactAttemptCursorPageSchema,
  NotificationCursorPageSchema, ProviderStaffCursorPageSchema, type CaseDetailCoordinator,
} from '@careloop/shared';
import { CoordinatorCaseActions } from '../../../../components/CoordinatorCaseActions';
import { TransitionActionPanel, loadTransitionPreview } from '../../../../components/TransitionActionPanel';
import { AttendanceForm, RejectReferralForm } from '../../../../components/ReferralAppointmentActions';
import { mayRecordAttendance, mayRejectReferral } from '../../../../lib/workflow-actions';
import { describeWorkflowSummary, loadPacketWorkflow, loadWorkflowAttention, loadWorkflowEvents } from '../../../../lib/workflow-data';
import { useWorkflowAction } from '../../../../lib/use-workflow-action';
import { ExplanationView } from '../../../../components/ExplanationView';
import { ReferralPacketView } from '../../../../components/ReferralPacketView';
import { ShellLayout } from '../../../../components/ShellLayout';
import { AttentionBadge, Button, Card, Spinner, StateBadge } from '../../../../components/ui';
import { apiFetch } from '../../../../lib/api';
import {
  CoordinatorCaseSchema, coordinatorNow, eligibleOwners, loadCursorItems,
  loadDemoClock, ownerLabel, taskProviderId,
} from '../../../../lib/coordinator';
import { formatEnumLabel, formatStaffDubaiDateTime, getDoctorCaseViewMode } from '../../../../lib/doctor-case';
import { reviewErrorMessage } from '../../../../lib/doctor-review';
import { formatDueTime } from '../../../../lib/doctor-worklist';
import { RoleGuard, useSession } from '../../../../lib/session';

async function loadEligibleOwners(data: CaseDetailCoordinator, signal?: AbortSignal) {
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

async function loadCase(id: string, signal?: AbortSignal) {
  const path = `/api/v1/cases/${encodeURIComponent(id)}`;
  const options = { cache: 'no-store', signal } as const;
  const data = await apiFetch(path, { schema: CoordinatorCaseSchema, ...options });
  const previewPromise = loadTransitionPreview(id, signal);
  if (getDoctorCaseViewMode(data) === 'REFERRAL_PACKET' && data.view === 'REFERRAL_PACKET') {
    const [preview, workflow] = await Promise.all([previewPromise, loadPacketWorkflow(data, signal)]);
    return { view: 'REFERRAL_PACKET', packet: data, preview, workflow } as const;
  }
  if (data.view !== 'FULL') throw new Error('Unexpected case view');

  const currentReferral = data.referrals.find((referral) => referral.status !== 'SUPERSEDED');
  const appointmentIds = (data.state === 'APPOINTMENT_SCHEDULED' && currentReferral?.status === 'ACCEPTED')
    ? loadCursorItems((query) => apiFetch(`/api/v1/referrals/${currentReferral.id}/appointments?${query}`, {
      schema: AppointmentCursorPageSchema, ...options,
    })).then((items) => new Set(items.map((item) => item.id))).catch(() => null)
    : Promise.resolve(null);
  const [attention, attempts, notifications, staff, clock, preview, events, currentAppointmentIds] = await Promise.all([
    loadWorkflowAttention(path, signal).catch(() => null),
    loadCursorItems((query) => apiFetch(`${path}/contact-attempts?${query}`, {
      schema: ContactAttemptCursorPageSchema, ...options,
    })).catch(() => null),
    loadCursorItems((query) => apiFetch(`/api/v1/notifications?${query}`, {
      schema: NotificationCursorPageSchema, ...options,
    })).then((items) => items.filter((item) => item.caseId === id)).catch(() => null),
    loadEligibleOwners(data, signal).catch(() => null),
    loadDemoClock(signal),
    previewPromise,
    loadWorkflowEvents(path, signal).catch(() => null),
    appointmentIds,
  ]);
  return { view: 'FULL', data, attention, attempts, notifications, staff, preview, events, currentAppointmentIds,
    now: coordinatorNow(clock, attention?.updatedAt ?? new Date(performance.timeOrigin + performance.now()).toISOString()) } as const;
}

function StaffTime({ value }: { value: string }) {
  return <time dateTime={value}>{formatStaffDubaiDateTime(value)} (Asia/Dubai)</time>;
}

function CoordinatorCaseDetail({ id }: { id: string }) {
  const { user } = useSession();
  const [details, setDetails] = useState<Awaited<ReturnType<typeof loadCase>> | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const reload = useCallback(async () => {
    try {
      const result = await loadCase(id);
      setDetails(result);
      setError('');
      const summary = result.view === 'FULL' ? result.data : result.workflow.summary;
      return summary ? describeWorkflowSummary(summary) : undefined;
    } catch (error) {
      setDetails(null);
      setError(reviewErrorMessage(error));
      throw error;
    }
  }, [id]);

  const action = useWorkflowAction(reload);

  useEffect(() => {
    const controller = new AbortController();
    void loadCase(id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setDetails(result);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(reviewErrorMessage(failure));
    });
    return () => controller.abort();
  }, [id, retry]);

  const feedback = <>
    <p role="status" aria-live="polite" aria-atomic="true" className="text-sm font-medium text-slate-800">{action.feedback}</p>
    {action.stale && <Button type="button" variant="outline" disabled={action.pending} onClick={() => void action.retry()}>Reload case</Button>}
  </>;
  const providerId = user?.providerId ?? null;
  if (details?.view === 'REFERRAL_PACKET') {
    return <ReferralPacketView packet={details.packet} preview={details.preview} workflow={details.workflow} backHref="/coordinator"
      role="COORDINATOR" providerId={providerId} busy={action.busy} runAction={action.runAction} feedback={feedback} />;
  }

  const currentReferral = details?.data.referrals.find((referral) => referral.status !== 'SUPERSEDED');
  const context = details && currentReferral && {
    role: 'COORDINATOR' as const, actorProviderId: providerId, receivingProviderId: currentReferral.toProvider.id,
    state: details.data.state, referralStatus: currentReferral.status,
  };
  const due = details ? formatDueTime(details.data, details.now) : null;
  return (
    <ShellLayout>
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <Link href="/coordinator" className="text-sm font-medium text-teal-900 underline">Back to queue</Link>
        {feedback}
        {!details && (error ? (
          <Card title="Case unavailable" headingLevel={2}>
            <p role="status">{error}</p>
            <Button type="button" variant="outline" className="mt-3" onClick={() => {
              setError('');
              setRetry((value) => value + 1);
            }}>Retry</Button>
          </Card>
        ) : <Spinner label="Loading case…" />)}
        {details && due && <>
          <header className="rounded-xl border border-slate-200 bg-white p-5">
            <h1 className="text-2xl font-bold">{details.data.id}</h1>
            <p className="mt-1"><bdi>{details.data.patient.name}</bdi> · MRN <bdi>{details.data.patient.syntheticMrn}</bdi></p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt>State</dt><dd><StateBadge state={details.data.state} /></dd></div>
              <div><dt>Urgency</dt><dd>{formatEnumLabel(details.data.urgencyLabel ?? details.data.intakeUrgency)}</dd></div>
              <div><dt>Owner</dt><dd><bdi>{ownerLabel(details.data.owner)}</bdi></dd></div>
              <div><dt>Due time</dt><dd>
                {due.dubai && details.data.dueAt && <><StaffTime value={details.data.dueAt} /><br /></>}
                <span className={due.overdue ? 'font-semibold text-rose-800' : ''}>{due.relative}</span>
              </dd></div>
              <div><dt>Escalation</dt><dd>{formatEnumLabel(details.data.escalationLevel)}</dd></div>
            </dl>
          </header>

          <Card title="Operational attention" headingLevel={2}>
            <AttentionBadge level={details.attention?.attentionLevel ?? details.data.attention.level}
              score={details.attention?.score ?? details.data.attention.score} />
            <p className="mt-2 text-sm">Operational workflow rule, not a clinical risk assessment.</p>
            {details.attention ? <>
              {details.attention.reasons.length ? <ul className="mt-2 list-disc ps-5">
                {details.attention.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}
              </ul> : <p className="mt-2">No active attention reasons.</p>}
              <p className="mt-2"><strong>Suggested action</strong> · {details.attention.suggestedAction}</p>
            </> : <p className="mt-2">Attention reasons could not load.</p>}
          </Card>

          <CoordinatorCaseActions data={details.data} attention={details.attention}
            attempts={details.attempts} staff={details.staff} busy={action.busy} runAction={action.runAction} />
          <TransitionActionPanel caseId={id} caseState={details.data.state} role="COORDINATOR" preview={details.preview}
            referralId={currentReferral?.id} excludedProviderId={currentReferral?.toProvider.id}
            busy={action.busy} runAction={action.runAction} />

          <Card title="Referrals" headingLevel={2}>
            {details.data.referrals.length ? <ul className="space-y-2 text-sm">
              {details.data.referrals.map((referral) => <li key={referral.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold"><bdi>{referral.toProvider.name}</bdi> · {formatEnumLabel(referral.status)}</p>
                <p>Created <StaffTime value={referral.createdAt} /></p>
                {referral.respondedAt && <p>Response recorded <StaffTime value={referral.respondedAt} /></p>}
                {referral.rejectionReason && <p dir="auto">{referral.rejectionReason}</p>}
                {referral.id === currentReferral?.id && context && mayRejectReferral(context) &&
                  <RejectReferralForm id={referral.id} busy={action.busy} runAction={action.runAction} />}
              </li>)}
            </ul> : <p>No referrals recorded.</p>}
          </Card>

          <Card title="Appointments" headingLevel={2}>
            {details.data.appointments.length ? <ul className="space-y-2 text-sm">
              {details.data.appointments.map((appointment) => <li key={appointment.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold">{formatEnumLabel(appointment.status)}</p>
                <StaffTime value={appointment.scheduledAt} />
                {appointment.location && <p dir="auto">{appointment.location}</p>}
                {appointment.attendedAt && <p>Attended <StaffTime value={appointment.attendedAt} /></p>}
                {appointment.delayReason && <p>{formatEnumLabel(appointment.delayReason)}</p>}
                {context && details.currentAppointmentIds?.has(appointment.id) && mayRecordAttendance(context, appointment.status) &&
                  <AttendanceForm id={appointment.id} busy={action.busy} runAction={action.runAction} />}
              </li>)}
            </ul> : <p>No appointments recorded.</p>}
          </Card>

          <Card title="Staff timeline" headingLevel={2}>
            {details.events?.length ? <ol className="space-y-2 text-sm">
              {details.events.map((event) => <li key={event.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold">{formatEnumLabel(event.type)}</p>
                <p><StaffTime value={event.createdAt} /> · <bdi>{event.actorName ?? formatEnumLabel(event.actorType)}</bdi></p>
                {event.toState && event.toState !== event.fromState && <p>
                  {event.fromState && <><StateBadge state={event.fromState} /> → </>}<StateBadge state={event.toState} />
                </p>}
              </li>)}
            </ol> : <p>{details.events ? 'No events recorded.' : 'Timeline could not load.'}</p>}
          </Card>

          <Card title="Case notifications" headingLevel={2}>
            {details.notifications?.length ? <ul className="space-y-2 text-sm">
              {details.notifications.map((notification) => <li key={notification.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold">{formatEnumLabel(notification.templateKey)} · {formatEnumLabel(notification.status)}</p>
                <p>{formatEnumLabel(notification.channel)} · <StaffTime value={notification.sentAt ?? notification.createdAt} /></p>
                {notification.acknowledgedAt && <p>Acknowledged <StaffTime value={notification.acknowledgedAt} /></p>}
                <p lang={notification.language === 'AR' ? 'ar' : 'en'} dir="auto">{notification.text}</p>
              </li>)}
            </ul> : <p>{details.notifications ? 'No notifications recorded.' : 'Notifications could not load.'}</p>}
          </Card>

          {details.data.approvedExplanation?.status === 'APPROVED' && (
            <Card title="Approved explanation" headingLevel={2}>
              <ExplanationView explanation={details.data.approvedExplanation} />
            </Card>
          )}
        </>}
      </div>
    </ShellLayout>
  );
}

export default function CoordinatorCasePage() {
  const { id } = useParams<{ id: string }>();
  return <RoleGuard allowedRole="COORDINATOR"><CoordinatorCaseDetail key={id} id={id} /></RoleGuard>;
}
