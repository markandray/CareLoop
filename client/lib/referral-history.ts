import type { ReferralStatus } from '@careloop/shared';

export function splitReferrals<T extends { id: string; createdAt: string; status: ReferralStatus }>(referrals: readonly T[]) {
  const ordered = [...referrals].sort((a, b) =>
    Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
  const current = ordered.find((referral) => referral.status !== 'SUPERSEDED');
  return { current, history: ordered.filter((referral) => referral !== current) };
}
