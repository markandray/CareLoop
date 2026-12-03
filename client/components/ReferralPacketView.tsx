import Link from 'next/link';
import type { ReferralPacket } from '@careloop/shared';
import { formatStaffDubaiDateTime, textOrNotProvided } from '../lib/doctor-case';
import type { TransitionPreview } from './DoctorTransitions';
import { TransitionActionPanel, type RunWorkflowAction, type StaffRole } from './TransitionActionPanel';
import { AttendanceForm, RejectReferralForm } from './ReferralAppointmentActions';
import { ResolveEscalationForm } from './ResolveEscalationForm';
import { mayRejectReferral, mayRecordAttendance, mayResolveEscalation } from '../lib/workflow-actions';
import { describeWorkflowSummary, type loadPacketWorkflow } from '../lib/workflow-data';
import { formatEnumLabel } from '../lib/doctor-case';
import { ExplanationView } from './ExplanationView';
import { ShellLayout } from './ShellLayout';
import { Badge, Card, EmptyState } from './ui';

export function ReferralPacketView({ packet, preview, workflow, role, providerId, busy, runAction, feedback, backHref = '/doctor' }: {
  packet: ReferralPacket;
  preview: TransitionPreview;
  workflow: Awaited<ReturnType<typeof loadPacketWorkflow>>;
  role: StaffRole;
  providerId: string | null;
  busy: boolean;
  runAction: RunWorkflowAction;
  feedback: React.ReactNode;
  backHref?: '/doctor' | '/coordinator';
}) {
  const { summary, attention, events } = workflow;
  const context = summary && {
    role, actorProviderId: providerId, receivingProviderId: packet.receivingProvider.id,
    state: summary.state, referralStatus: packet.status,
  };
  return (
    <ShellLayout>
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <Link href={backHref} className="text-sm font-medium text-teal-900 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700">
          Back to worklist
        </Link>

        <header className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-900">
                <bdi>{packet.caseId}</bdi>
              </h1>
              <p className="mt-1 text-sm text-slate-700">
                <bdi>{packet.patient.name}</bdi> · MRN <bdi>{packet.patient.syntheticMrn}</bdi>
              </p>
              <p className="text-xs text-slate-500"><bdi>{packet.receivingProvider.name}</bdi></p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={packet.urgencyLabel === 'URGENT' ? 'danger' : 'neutral'}>{packet.urgencyLabel}</Badge>
              <Badge variant={packet.status === 'ACCEPTED' ? 'info' : packet.status === 'REJECTED' ? 'danger' : 'warning'}>{packet.status}</Badge>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs font-semibold text-slate-500">Patient</dt><dd><bdi>{packet.patient.name}</bdi></dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">MRN</dt><dd><bdi>{packet.patient.syntheticMrn}</bdi></dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Preferred language / channel</dt><dd>{packet.patient.preferredLanguage} · {packet.patient.preferredChannel}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Urgency</dt><dd>{packet.urgencyLabel}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Receiving provider</dt><dd><bdi>{packet.receivingProvider.name}</bdi></dd></div>
            <div>
              <dt className="text-xs font-semibold text-slate-500">Status</dt>
              <dd>
                {packet.status}
                {packet.respondedAt ? ` · responded ${formatStaffDubaiDateTime(packet.respondedAt)} (Asia/Dubai)` : ''}
              </dd>
            </div>
          </dl>
        </header>

        {feedback}
        {summary ? <>
          <p className="text-sm">{describeWorkflowSummary(summary)}</p>
          <TransitionActionPanel caseId={packet.caseId} caseState={summary.state} role={role}
            referralId={packet.referralId} preview={preview} busy={busy} runAction={runAction} />
          {attention && role === 'DOCTOR' && mayResolveEscalation(role, summary.state, summary.escalationLevel) &&
            <Card title={`Escalation · ${formatEnumLabel(summary.escalationLevel)}`} headingLevel={2}>
              <ResolveEscalationForm caseId={packet.caseId} needsDelayReason={attention.overdueBy > 0} busy={busy} runAction={runAction} />
            </Card>}
        </> : <p role="alert">Current workflow details could not load. Reload the case to continue.</p>}

        <Card title="Referral packet details" headingLevel={2}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-slate-500">Referral reason</dt>
              <dd className="mt-1 whitespace-pre-line text-sm text-slate-900">{textOrNotProvided(packet.referralReason)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-500">Recommended next step</dt>
              <dd className="mt-1 whitespace-pre-line text-sm text-slate-900">{textOrNotProvided(packet.recommendedNextStep)}</dd>
            </div>
          </dl>
          {context && mayRejectReferral(context) && <RejectReferralForm id={packet.referralId} busy={busy} runAction={runAction} />}
        </Card>

        <Card title="Approved explanation" headingLevel={2}>
          <ExplanationView explanation={packet.approvedExplanation} />
        </Card>

        <Card title="Appointments" headingLevel={2}>
          {packet.appointments.length ? (
            <ul className="space-y-3">
              {packet.appointments.map((appointment) => (
                <li key={appointment.id} className="rounded-lg border border-slate-200 p-3">
                  <p className="font-semibold text-slate-900">
                    {formatStaffDubaiDateTime(appointment.scheduledAt)} (Asia/Dubai)
                  </p>
                  <p className="text-sm text-slate-700">{appointment.status}</p>
                  {appointment.location && <p className="text-sm text-slate-600">{appointment.location}</p>}
                  {appointment.attendedAt && (
                    <p className="text-xs text-slate-500">
                      Attended {formatStaffDubaiDateTime(appointment.attendedAt)} (Asia/Dubai)
                    </p>
                  )}
                  {context && mayRecordAttendance(context, appointment.status) &&
                    <AttendanceForm id={appointment.id} busy={busy} runAction={runAction} />}
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No appointments recorded" />}
        </Card>
        <Card title="Operational attention" headingLevel={2}>
          {attention ? <>
            <p>{attention.label}</p>
            {attention.reasons.length > 0 && <ul className="list-disc ps-5">
              {attention.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}
            </ul>}
          </> : <p>Attention details could not load.</p>}
        </Card>
        <Card title="Staff timeline" headingLevel={2}>
          {events?.length ? <ol className="space-y-2 text-sm">
            {events.map((event) => <li key={event.id}>
              {formatEnumLabel(event.type)} · <time dateTime={event.createdAt}>{formatStaffDubaiDateTime(event.createdAt)} (Asia/Dubai)</time>
            </li>)}
          </ol> : <p>{events ? 'No events recorded.' : 'Timeline could not load.'}</p>}
        </Card>
      </div>
    </ShellLayout>
  );
}
