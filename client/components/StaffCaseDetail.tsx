'use client';

import React, { useEffect, useState } from 'react';
import { ReferralPacketView } from './ReferralPacketView';
import { DoctorReview } from './DoctorReview';
import type { TransitionPreview } from './DoctorTransitions';
import { TransitionActionPanel, loadTransitionPreview, workflowCasePath } from './TransitionActionPanel';
import { RejectReferralForm } from './ReferralAppointmentActions';
import { ResolveEscalationForm } from './ResolveEscalationForm';
import { mayRejectReferral, mayResolveEscalation } from '../lib/workflow-actions';
import { describeWorkflowSummary, loadPacketWorkflow, loadWorkflowAttention, loadWorkflowEvents } from '../lib/workflow-data';
import { useWorkflowAction } from '../lib/use-workflow-action';
import { reviewErrorMessage } from '../lib/doctor-review';
import { ExplanationView } from './ExplanationView';
import { OwnerAssignmentForm } from './OwnerAssignmentForm';
import { getAdminCaseScreen } from '../lib/admin-case';
import { loadEligibleOwners } from '../lib/coordinator';
import Link from 'next/link';
import { z } from 'zod';
import {
  CaseDetailDoctorSchema,
  EvidenceCursorPageSchema,
  ReferralPacketSchema,
  type AttentionResponse,
  type CaseEventDtoStaff,
  type EvidenceCursorPage,
  type EvidenceDto,
  type ProviderStaffDto,
} from '@careloop/shared';
import { apiFetch } from '../lib/api';
import { useSession } from '../lib/session';
import { ShellLayout } from './ShellLayout';
import { AttentionBadge, Button, Card, EmptyState, ErrorBanner, Spinner, StateBadge } from './ui';
import { formatDueTime } from '../lib/doctor-worklist';
import {
  SECTION_UNAVAILABLE_MESSAGE,
  formatEnumLabel,
  formatRecordEntries,
  formatStaffDubaiDateTime,
  getClosedCaseAttentionMessage,
  getIntakeDisplayFields,
  textOrNotProvided,
} from '../lib/doctor-case';

const DoctorCaseResponseSchema = z.discriminatedUnion('view', [
  CaseDetailDoctorSchema,
  ReferralPacketSchema,
]);
type DoctorCaseResponse = z.infer<typeof DoctorCaseResponseSchema>;

function loadDoctorCase(caseId: string) {
  return apiFetch<DoctorCaseResponse>(`/api/v1/cases/${encodeURIComponent(caseId)}`, { schema: DoctorCaseResponseSchema, cache: 'no-store' });
}

type SectionState<T> =
  | { status: 'loading'; data: T }
  | { status: 'ready'; data: T }
  | { status: 'error'; data: T };

async function loadCaseEvidence(caseId: string): Promise<EvidenceDto[]> {
  const evidence: EvidenceDto[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const page: EvidenceCursorPage = await apiFetch(
      `/api/v1/cases/${encodeURIComponent(caseId)}/evidence?${query}`,
      { method: 'GET', schema: EvidenceCursorPageSchema },
    );
    evidence.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return evidence;
}

function RecordDetails({
  record,
  summaryLabel,
}: {
  record: Record<string, unknown> | null;
  summaryLabel: string;
}) {
  const entries = formatRecordEntries(record);
  if (!entries.length) return null;
  return (
    <details className="mt-2 text-xs text-slate-600">
      <summary className="cursor-pointer font-medium">
        {entries.length <= 3 ? summaryLabel : `${summaryLabel} (${entries.length} fields)`}
      </summary>
      <dl className="mt-2 grid gap-1 ps-3">
        {entries.map((entry, idx) => (
          <div key={`${entry.label}-${idx}`} className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-2">
            <dt className="font-medium">{entry.label}</dt>
            <dd className="break-words">{entry.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function SectionLoadError() {
  return (
    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
      {SECTION_UNAVAILABLE_MESSAGE}
    </p>
  );
}

export function StaffCaseDetail({ id, role }: { id: string; role: 'DOCTOR' | 'ADMIN' }) {
  const admin = role === 'ADMIN';
  const backHref = admin ? '/admin' : '/doctor';
  const backLabel = admin ? 'Back to administration' : 'Back to worklist';
  const [unavailable, setUnavailable] = useState(false);
  const [staff, setStaff] = useState<ProviderStaffDto[] | null>(null);
  const [caseResponse, setCaseResponse] = useState<DoctorCaseResponse | null>(null);
  const [attentionState, setAttentionState] = useState<SectionState<AttentionResponse | null>>({ status: 'loading', data: null });
  const [eventsState, setEventsState] = useState<SectionState<CaseEventDtoStaff[]>>({ status: 'loading', data: [] });
  const [evidenceState, setEvidenceState] = useState<SectionState<EvidenceDto[]>>({ status: 'loading', data: [] });
  const [now, setNow] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<TransitionPreview>({ status: 'loading' });
  const { user } = useSession();
  const [packetWorkflow, setPacketWorkflow] = useState<Awaited<ReturnType<typeof loadPacketWorkflow>> | null>(null);

  const refresh = React.useCallback(async () => {
    const path = workflowCasePath(id);
    async function loadCase() {
      if (!admin) return loadDoctorCase(id);
      const raw = await apiFetch<unknown>(path, { cache: 'no-store' });
      const screen = getAdminCaseScreen(raw);
      return screen.view === 'FULL' ? screen.data : null;
    }
    const [nextCase, nextPreview] = await Promise.all([
      loadCase(),
      admin ? Promise.resolve<TransitionPreview>({ status: 'loading' }) : loadTransitionPreview(id),
    ]);
    setUnavailable(nextCase === null);
    if (!nextCase) {
      setCaseResponse(null);
      return undefined;
    }
    if (nextCase.view === 'REFERRAL_PACKET') {
      const workflow = await loadPacketWorkflow(nextCase);
      setPacketWorkflow(workflow);
      setCaseResponse(nextCase);
      setPreview(nextPreview);
      return workflow.summary ? describeWorkflowSummary(workflow.summary) : undefined;
    }

    const [attention, events, evidence, owners] = await Promise.all([
      nextCase.state === 'CLOSED' && admin ? null : loadWorkflowAttention(path).catch(() => null),
      loadWorkflowEvents(path).catch(() => null),
      loadCaseEvidence(id).catch(() => null),
      admin ? loadEligibleOwners(nextCase).catch(() => null) : null,
    ]);
    setStaff(owners);
    setAttentionState(attention || (admin && nextCase.state === 'CLOSED') ? { status: 'ready', data: attention } : { status: 'error', data: null });
    setNow(attention?.updatedAt ?? null);
    setEventsState(events ? { status: 'ready', data: events } : { status: 'error', data: [] });
    setEvidenceState(evidence ? { status: 'ready', data: evidence } : { status: 'error', data: [] });
    setCaseResponse(nextCase);
    setPreview(nextPreview);
    return describeWorkflowSummary(nextCase);
  }, [admin, id]);

  const action = useWorkflowAction(async () => {
    try {
      const summary = await refresh();
      setError(null);
      return summary;
    } catch (error) {
      setError(reviewErrorMessage(error));
      throw error;
    }
  });

  useEffect(() => {
    let active = true;
    // The case detail is keyed by case ID. Ignore initial load errors after navigation.
    void refresh()
      .catch((failure: unknown) => { if (active) setError(reviewErrorMessage(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const feedback = <>
    <p role="status" aria-live="polite" aria-atomic="true" className="text-sm font-medium text-slate-800">{action.feedback}</p>
    {action.stale && <Button type="button" variant="outline" disabled={action.pending} onClick={() => void action.retry()}>Reload case</Button>}
  </>;

  if (loading) {
    return (
      <ShellLayout>
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <Spinner label="Loading case…" />
        </div>
      </ShellLayout>
    );
  }
  if (unavailable && !error) {
    return <ShellLayout>
      <Link href={backHref} className="text-sm font-semibold text-teal-900 underline">{backLabel}</Link>
      <p className="mt-4">This view is not available</p>
    </ShellLayout>;
  }
  if (error || !caseResponse) {
    return (
      <ShellLayout>
        {feedback}
        <ErrorBanner
          title="Case unavailable"
          message={error ?? 'We could not load this case.'}
        />
        <Link href={backHref} className="mt-4 inline-block text-sm font-semibold text-teal-900 underline">
          {backLabel}
        </Link>
      </ShellLayout>
    );
  }

  if (caseResponse.view === 'REFERRAL_PACKET') {
    return packetWorkflow && <ReferralPacketView packet={caseResponse} preview={preview} workflow={packetWorkflow}
      role="DOCTOR" providerId={user?.providerId ?? null} busy={action.busy} runAction={action.runAction} feedback={feedback} />;
  }

  const detail = caseResponse;
  const currentReferral = detail.referrals.find((referral) => referral.status !== 'SUPERSEDED');
  const context = currentReferral && {
    role: 'DOCTOR' as const, actorProviderId: user?.providerId ?? null,
    receivingProviderId: currentReferral.toProvider.id, state: detail.state, referralStatus: currentReferral.status,
  };
  const owner = detail.owner.kind === 'USER'
    ? detail.owner.name
    : detail.owner.kind === 'QUEUE'
      ? `${detail.owner.role} queue`
      : 'Unassigned';
  const due = formatDueTime(detail, now ?? attentionState.data?.updatedAt ?? detail.updatedAt);
  const closedAttentionMessage = getClosedCaseAttentionMessage(detail.state);
  const intakeDisplay = getIntakeDisplayFields(detail.intake);

  return (
    <ShellLayout>
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <Link href={backHref} className="text-sm font-medium text-teal-900 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700">
          {backLabel}
        </Link>
        {admin && <p className="rounded-lg bg-slate-100 p-3 text-sm font-semibold">Read-only view</p>}
        <header className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-900"><bdi>{detail.id}</bdi></h1>
              <p className="mt-1 text-sm text-slate-700"><bdi>{detail.patient.name}</bdi> · MRN <bdi>{detail.patient.syntheticMrn}</bdi></p>
              <p className="text-xs text-slate-500">{detail.originProvider.name}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StateBadge state={detail.state} />
              <AttentionBadge level={detail.attention.level} score={detail.attention.score} />
            </div>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs font-semibold text-slate-500">Urgency</dt><dd>Intake {intakeDisplay.intakeUrgency}; confirmed {detail.urgencyLabel ?? 'not set'}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Owner</dt><dd><bdi>{owner}</bdi></dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Due</dt><dd className={due.overdue ? 'font-semibold text-rose-800' : ''}>{due.relative}{due.dubai && ` · ${due.dubai} (Asia/Dubai)`}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Escalation</dt><dd>{detail.escalationLevel === 'LEVEL_0' ? 'None' : detail.escalationLevel.replace('_', ' ')}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Pathway</dt><dd>{detail.pathway}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Screening type</dt><dd>{detail.screeningType}</dd></div>
          </dl>
        </header>

        <Card title="Clinical information" headingLevel={2}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs font-semibold text-slate-500">Result category</dt><dd className="mt-1 text-sm text-slate-900">{intakeDisplay.resultCategory}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Intake urgency</dt><dd className="mt-1 text-sm text-slate-900">{intakeDisplay.intakeUrgency}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Preliminary summary</dt><dd className="mt-1 whitespace-pre-line text-sm text-slate-900">{intakeDisplay.preliminarySummary}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Recommended action</dt><dd className="mt-1 whitespace-pre-line text-sm text-slate-900">{intakeDisplay.recommendedAction}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Approved summary</dt><dd className="mt-1 whitespace-pre-line text-sm text-slate-900">{textOrNotProvided(detail.approved.resultSummaryApproved ?? detail.resultSummaryApproved)}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Approved next step</dt><dd className="mt-1 whitespace-pre-line text-sm text-slate-900">{textOrNotProvided(detail.approved.recommendedNextStep ?? detail.recommendedNextStep)}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Review draft</dt><dd className="mt-1 text-sm text-slate-900">{detail.explanations.some((item) => item.status === 'APPROVED' && item.current) ? 'Approved review fields are reflected above.' : 'No approved review fields yet.'}</dd></div>
          </dl>
        </Card>

        {!admin && detail.state === 'NEW' ? (
          <DoctorReview
            key={detail.reviewDraft.draftHash}
            detail={detail}
            transition={preview.status === 'ready' ? preview.items.find((item) => item.transitionKey === 'REVIEW_CASE') : undefined}
            busy={action.busy}
            needsReload={action.stale}
            onReload={() => void action.retry()}
            runAction={async (request, success) => { await action.runAction(request, success); }}
          />
        ) : detail.state === 'CLINICIAN_REVIEWED' && (
          <Card title="Reviewed" headingLevel={2}>
            <p className="text-sm">
              {detail.reviewReadiness.resultReviewedDispatched
                ? 'The coordinator sent the update to the patient.'
                : 'The coordinator now sends the update to the patient. The update is waiting to be sent.'}
            </p>
          </Card>
        )}
        {feedback}
        {admin && detail.state !== 'CLOSED' && <OwnerAssignmentForm caseId={id} staff={staff} busy={action.busy} runAction={action.runAction} />}
        {!admin && detail.state !== 'NEW' && <TransitionActionPanel caseId={id} caseState={detail.state} role="DOCTOR" preview={preview}
          isOriginProvider={user?.providerId === detail.originProvider.id}
          referralId={currentReferral?.id} busy={action.busy} runAction={action.runAction} />}
        {!admin && mayResolveEscalation('DOCTOR', detail.state, detail.escalationLevel) &&
          <Card title={`Escalation · ${formatEnumLabel(detail.escalationLevel)}`} headingLevel={2}>
            {attentionState.data ?
              <ResolveEscalationForm caseId={id} needsDelayReason={attentionState.data.overdueBy > 0} busy={action.busy} runAction={action.runAction} />
              : <p>Refresh the attention details before resolving this escalation.</p>}
          </Card>}

        <Card
          title="Operational attention"
          subtitle={attentionState.data?.label ?? 'Operational workflow rule, not a clinical risk assessment.'}
          headingLevel={2}
        >
          {closedAttentionMessage ? (
            <div className="space-y-3">
              <p><AttentionBadge level={detail.attention.level} score={detail.attention.score} /></p>
              <p className="text-sm font-medium text-slate-800">{closedAttentionMessage}</p>
              {attentionState.status === 'error' && <SectionLoadError />}
            </div>
          ) : attentionState.status === 'loading' ? (
            <div className="flex justify-center py-4"><Spinner label="Loading attention…" /></div>
          ) : attentionState.status === 'error' ? (
            <SectionLoadError />
          ) : (
            <div className="space-y-3">
              <p><AttentionBadge level={detail.attention.level} score={detail.attention.score} /></p>
              {attentionState.data?.reasons.length ? (
                <ul className="list-disc space-y-1 ps-5 text-sm text-slate-700">
                  {attentionState.data.reasons.map((reason, index) => (
                    <li key={`${reason.code}-${index}`}>{reason.text}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-600">No operational reasons are currently listed.</p>
              )}
              <div>
                <h3 className="text-xs font-semibold text-slate-500">Suggested operational action</h3>
                <p className="mt-1 text-sm text-slate-900">{attentionState.data?.suggestedAction ?? 'No action currently suggested.'}</p>
              </div>
              <p className="text-xs font-semibold text-slate-800">Operational workflow rule, not a clinical risk assessment.</p>
            </div>
          )}
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Referrals" headingLevel={2}>
            {detail.referrals.length ? (
              <ul className="space-y-3">
                {detail.referrals.map((referral) => (
                  <li key={referral.id} className="rounded-lg border border-slate-200 p-3">
                    <p className="font-semibold text-slate-900">{referral.toProvider.name}</p>
                    <p className="text-sm text-slate-700">
                      {referral.status}
                      {referral.respondedAt ? ` · responded ${formatStaffDubaiDateTime(referral.respondedAt)}` : ''}
                    </p>
                    {referral.reason && <p className="mt-1 text-sm text-slate-600">{referral.reason}</p>}
                    {referral.rejectionReason && <p className="mt-1 text-sm text-rose-800">Reason: {referral.rejectionReason}</p>}
                    {!admin && referral.id === currentReferral?.id && context && mayRejectReferral(context) &&
                      <RejectReferralForm id={referral.id} busy={action.busy} runAction={action.runAction} />}
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No referrals recorded" />}
          </Card>

          <Card title="Appointments" headingLevel={2}>
            {detail.appointments.length ? (
              <ul className="space-y-3">
                {detail.appointments.map((appointment) => (
                  <li key={appointment.id} className="rounded-lg border border-slate-200 p-3">
                    <p className="font-semibold text-slate-900">{formatStaffDubaiDateTime(appointment.scheduledAt)} (Asia/Dubai)</p>
                    <p className="text-sm text-slate-700">{appointment.status}</p>
                    {appointment.location && <p className="text-sm text-slate-600">{appointment.location}</p>}
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No appointments recorded" />}
          </Card>
        </div>

        {detail.state !== 'NEW' && <Card title="Explanations" headingLevel={2}>
          {detail.explanations.length ? (
            <ul className="space-y-3">
              {detail.explanations.map((item) => {
                const status = !item.current ? 'STALE' : item.status;
                return (
                  <li key={item.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-semibold text-slate-900">{item.language}</p>
                      <span className="rounded-full border border-slate-300 px-2 py-0.5 text-xs font-semibold">{status}</span>
                    </div>
                    <ExplanationView explanation={item} />
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="No explanations recorded" />}
        </Card>}

        <Card title="Evidence" headingLevel={2}>
          {evidenceState.status === 'loading' ? (
            <div className="flex justify-center py-4"><Spinner label="Loading evidence…" /></div>
          ) : evidenceState.status === 'error' ? (
            <SectionLoadError />
          ) : evidenceState.data.length ? (
            <ul className="space-y-3">
              {evidenceState.data.map((item) => (
                <li key={item.id} className="rounded-lg border border-slate-200 p-3">
                  <p className="font-semibold text-slate-900">{formatEnumLabel(item.kind)}</p>
                  <p className="text-xs text-slate-600">
                    <time dateTime={item.createdAt}>{formatStaffDubaiDateTime(item.createdAt)} (Asia/Dubai)</time>
                  </p>
                  <RecordDetails record={item.details} summaryLabel="Evidence details" />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No evidence recorded" />}
        </Card>

        <Card title="Staff timeline" headingLevel={2}>
          {eventsState.status === 'loading' ? (
            <div className="flex justify-center py-4"><Spinner label="Loading timeline…" /></div>
          ) : eventsState.status === 'error' ? (
            <SectionLoadError />
          ) : eventsState.data.length ? (
            <ol className="space-y-3">
              {eventsState.data.map((event) => (
                <li key={event.id} className="border-s-2 border-slate-300 ps-4">
                  <p className="font-semibold text-slate-900">{formatEnumLabel(event.type)}</p>
                  <p className="text-xs text-slate-600">
                    <bdi>{event.actorName ?? (event.actorType === 'SYSTEM' ? 'System' : 'Unknown actor')}</bdi> ·{' '}
                    <time dateTime={event.createdAt}>{formatStaffDubaiDateTime(event.createdAt)} (Asia/Dubai)</time>
                  </p>
                  <RecordDetails record={event.payload} summaryLabel="Event details" />
                </li>
              ))}
            </ol>
          ) : <EmptyState title="No events recorded" />}
        </Card>
      </div>
    </ShellLayout>
  );
}
