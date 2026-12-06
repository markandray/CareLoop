import type { ReactNode } from 'react';
import type { ReferralSummary } from '@careloop/shared';
import { formatEnumLabel, formatStaffDubaiDateTime } from '../lib/doctor-case';
import { splitReferrals } from '../lib/referral-history';
import { Card } from './ui';

function StaffTime({ value }: { value: string }) {
  return <time dateTime={value}>{formatStaffDubaiDateTime(value)} (Asia/Dubai)</time>;
}

function ReferralDetails({ referral }: { referral: ReferralSummary }) {
  return <>
    <p className="font-semibold"><bdi>{referral.toProvider.name}</bdi> · {formatEnumLabel(referral.status)}</p>
    <p>Created <StaffTime value={referral.createdAt} /></p>
    {referral.respondedAt && <p>Response recorded <StaffTime value={referral.respondedAt} /></p>}
    {referral.reason && <p dir="auto">{referral.reason}</p>}
    {referral.rejectionReason && <p dir="auto">Rejection reason: {referral.rejectionReason}</p>}
  </>;
}

export function StaffReferrals({ referrals, dueAt, children }: {
  referrals: readonly ReferralSummary[];
  dueAt: string | null;
  children?: ReactNode;
}) {
  const { current, history } = splitReferrals(referrals);
  return <Card title="Referrals" headingLevel={2}>
    {!referrals.length && <p>No referrals recorded.</p>}
    {current && <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
      <h3 className="font-semibold">Current referral</h3>
      <ReferralDetails referral={current} />
      {dueAt && <p>Case due <StaffTime value={dueAt} /></p>}
      {children}
    </div>}
    {!!history.length && <div className="mt-3 space-y-2 text-sm">
      <h3 className="font-semibold">Referral history</h3>
      <ul className="space-y-2">
        {history.map((referral) => <li key={referral.id} className="rounded-lg border border-slate-200 p-3">
          <ReferralDetails referral={referral} />
        </li>)}
      </ul>
    </div>}
  </Card>;
}
