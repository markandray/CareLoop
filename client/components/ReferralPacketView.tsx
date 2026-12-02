import Link from 'next/link';
import type { ReferralPacket } from '@careloop/shared';
import { formatStaffDubaiDateTime, textOrNotProvided } from '../lib/doctor-case';
import { DoctorTransitions, type TransitionPreview } from './DoctorTransitions';
import { ExplanationView } from './ExplanationView';
import { ShellLayout } from './ShellLayout';
import { Badge, Card, EmptyState } from './ui';

export function ReferralPacketView({ packet, preview, backHref = '/doctor' }: {
  packet: ReferralPacket; preview: TransitionPreview; backHref?: '/doctor' | '/coordinator';
}) {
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

        <DoctorTransitions preview={preview} />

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
