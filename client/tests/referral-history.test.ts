import { describe, expect, it } from 'vitest';
import { splitReferrals } from '../lib/referral-history';

const rejected = { id: 'old', status: 'REJECTED', createdAt: '2026-11-01T00:00:00Z' } as const;
const superseded = { id: 'previous', status: 'SUPERSEDED', createdAt: '2026-11-02T00:00:00Z' } as const;
const pending = { id: 'new', status: 'PENDING', createdAt: '2026-11-03T00:00:00Z' } as const;

describe('staff referrals', () => {
  it('shows the latest active referral first and older referrals in reverse chronological order', () => {
    expect(splitReferrals([rejected, pending, superseded])).toEqual({
      current: pending, history: [superseded, rejected],
    });
  });

  it('keeps a rejected referral current until reassigned and never selects a superseded referral', () => {
    expect(splitReferrals([rejected, superseded])).toEqual({ current: rejected, history: [superseded] });
    expect(splitReferrals([superseded])).toEqual({ current: undefined, history: [superseded] });
  });
});
