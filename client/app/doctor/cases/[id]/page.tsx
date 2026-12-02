'use client';

import React, { useEffect, useState } from 'react';
import { ExplanationView } from '../../../../components/ExplanationView';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { z } from 'zod';
import {
  AttentionResponseSchema,
  CaseDetailDoctorSchema,
  CaseEventStaffCursorPageSchema,
  EvidenceCursorPageSchema,
  ExplanationDtoSchema,
  ReferralPacketSchema,
  type AttentionResponse,
  type CaseDetailDoctor,
  type CaseEventDtoStaff,
  type CaseEventStaffCursorPage,
  type EvidenceCursorPage,
  type EvidenceDto,
  type ExplanationDto,
  type ReferralPacket,
} from '@careloop/shared';
import { apiFetch } from '../../../../lib/api';
import { RoleGuard } from '../../../../lib/session';
import { ShellLayout } from '../../../../components/ShellLayout';
import { AttentionBadge, Badge, Card, EmptyState, ErrorBanner, Spinner, StateBadge } from '../../../../components/ui';
import { formatDueTime } from '../../../../lib/doctor-worklist';
import {
  SECTION_UNAVAILABLE_MESSAGE,
  formatEnumLabel,
  formatRecordEntries,
  formatStaffDubaiDateTime,
  getClosedCaseAttentionMessage,
  getDoctorCaseViewMode,
  getIntakeDisplayFields,
  textOrNotProvided,
} from '../../../../lib/doctor-case';

const DoctorCaseResponseSchema = z.discriminatedUnion('view', [
  CaseDetailDoctorSchema,
  ReferralPacketSchema,
]);
type DoctorCaseResponse = z.infer<typeof DoctorCaseResponseSchema>;

const ExplanationListSchema = z.object({ items: z.array(ExplanationDtoSchema) }).strict();
type ExplanationList = z.infer<typeof ExplanationListSchema>;

type SectionState<T> =
  | { status: 'loading'; data: T }
  | { status: 'ready'; data: T }
  | { status: 'error'; data: T };

async function loadStaffEvents(caseId: string): Promise<CaseEventDtoStaff[]> {
  const events: CaseEventDtoStaff[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const page: CaseEventStaffCursorPage = await apiFetch(
      `/api/v1/cases/${encodeURIComponent(caseId)}/events?${query}`,
      { method: 'GET', schema: CaseEventStaffCursorPageSchema },
    );
    events.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return events;
}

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

function ReferralPacketView({ packet }: { packet: ReferralPacket }) {
  return (
    <ShellLayout>
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <Link href="/doctor" className="text-sm font-medium text-teal-900 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700">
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
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No appointments recorded" />}
        </Card>
      </div>
    </ShellLayout>
  );
}

function DoctorCaseDetail() {
  const { id } = useParams<{ id: string }>();
  const [caseResponse, setCaseResponse] = useState<DoctorCaseResponse | null>(null);
  const [attentionState, setAttentionState] = useState<SectionState<AttentionResponse | null>>({ status: 'loading', data: null });
  const [eventsState, setEventsState] = useState<SectionState<CaseEventDtoStaff[]>>({ status: 'loading', data: [] });
  const [explanationsState, setExplanationsState] = useState<SectionState<ExplanationDto[]>>({ status: 'loading', data: [] });
  const [evidenceState, setEvidenceState] = useState<SectionState<EvidenceDto[]>>({ status: 'loading', data: [] });
  const [now, setNow] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(false);
      setAttentionState({ status: 'loading', data: null });
      setEventsState({ status: 'loading', data: [] });
      setExplanationsState({ status: 'loading', data: [] });
      setEvidenceState({ status: 'loading', data: [] });

      let caseData: DoctorCaseResponse;
      try {
        caseData = await apiFetch<DoctorCaseResponse>(
          `/api/v1/cases/${encodeURIComponent(id)}`,
          { method: 'GET', schema: DoctorCaseResponseSchema },
        );
      } catch {
        if (active) {
          setError(true);
          setLoading(false);
        }
        return;
      }

      if (!active) return;
      setCaseResponse(caseData);
      setLoading(false);

      if (getDoctorCaseViewMode(caseData) === 'REFERRAL_PACKET') {
        return;
      }

      const loadAttention = async () => {
        try {
          const attentionData = await apiFetch<AttentionResponse>(
            `/api/v1/cases/${encodeURIComponent(id)}/attention`,
            { method: 'GET', schema: AttentionResponseSchema },
          );
          if (active) {
            setAttentionState({ status: 'ready', data: attentionData });
            setNow(attentionData.updatedAt);
          }
        } catch {
          if (active) setAttentionState({ status: 'error', data: null });
        }
      };

      const loadEvents = async () => {
        try {
          const eventItems = await loadStaffEvents(id);
          if (active) setEventsState({ status: 'ready', data: eventItems });
        } catch {
          if (active) setEventsState({ status: 'error', data: [] });
        }
      };

      const loadExplanations = async () => {
        try {
          const explanationData = await apiFetch<ExplanationList>(
            `/api/v1/cases/${encodeURIComponent(id)}/explanations`,
            { method: 'GET', schema: ExplanationListSchema },
          );
          if (active) setExplanationsState({ status: 'ready', data: explanationData.items });
        } catch {
          if (active) setExplanationsState({ status: 'error', data: [] });
        }
      };

      const loadEvidence = async () => {
        try {
          const evidenceItems = await loadCaseEvidence(id);
          if (active) setEvidenceState({ status: 'ready', data: evidenceItems });
        } catch {
          if (active) setEvidenceState({ status: 'error', data: [] });
        }
      };

      void Promise.allSettled([
        loadAttention(),
        loadEvents(),
        loadExplanations(),
        loadEvidence(),
      ]);
    };
    void load();
    return () => { active = false; };
  }, [id]);

  if (loading) {
    return (
      <ShellLayout>
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <Spinner label="Loading case…" />
        </div>
      </ShellLayout>
    );
  }
  if (error || !caseResponse) {
    return (
      <ShellLayout>
        <ErrorBanner
          title="Case unavailable"
          message="We could not load this case. Check that it belongs to your provider, then try again."
        />
        <Link href="/doctor" className="mt-4 inline-block text-sm font-semibold text-teal-900 underline">
          Back to worklist
        </Link>
      </ShellLayout>
    );
  }

  if (getDoctorCaseViewMode(caseResponse) === 'REFERRAL_PACKET') {
    return <ReferralPacketView packet={caseResponse as ReferralPacket} />;
  }

  const detail = caseResponse as CaseDetailDoctor;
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
        <Link href="/doctor" className="text-sm font-medium text-teal-900 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700">
          Back to worklist
        </Link>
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

        <Card title="Explanations" headingLevel={2}>
          {explanationsState.status === 'loading' ? (
            <div className="flex justify-center py-4"><Spinner label="Loading explanations…" /></div>
          ) : explanationsState.status === 'error' ? (
            <SectionLoadError />
          ) : explanationsState.data.length ? (
            <ul className="space-y-3">
              {explanationsState.data.map((item) => {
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
        </Card>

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

export default function DoctorCasePage() {
  return <RoleGuard allowedRole="DOCTOR"><DoctorCaseDetail /></RoleGuard>;
}
