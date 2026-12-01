import { describe, expect, it } from 'vitest';
import {
  TEST_DB_ADVISORY_LOCK_KEY,
  TEST_DB_LOCK_BUSY_MESSAGE,
  maintenanceDatabaseUrl,
} from '../scripts/with-test-db-lock.mjs';

describe('test:db advisory lock', () => {
  it('uses a fixed positive safe-integer lock key', () => {
    expect(Number.isSafeInteger(TEST_DB_ADVISORY_LOCK_KEY)).toBe(true);
    expect(TEST_DB_ADVISORY_LOCK_KEY).toBeGreaterThan(0);
    // The key must be stable so two processes collide on the same advisory lock.
    expect(TEST_DB_ADVISORY_LOCK_KEY).toBe(728195301);
  });

  it('uses the required busy message verbatim', () => {
    expect(TEST_DB_LOCK_BUSY_MESSAGE).toBe(
      'Another test:db run is already using careloop_test. Wait for it or stop it.',
    );
  });

  it('locks on the maintenance database instead of careloop_test', () => {
    const url = maintenanceDatabaseUrl(
      'postgresql://careloop:secret@db:5432/careloop_test?schema=public',
    );
    expect(url).toContain('/postgres');
    expect(url).not.toContain('/careloop_test');
    expect(url).toContain('connection_limit=1');
  });

  it('keeps the existing _test guard when building the maintenance URL', async () => {
    const { assertTestDatabaseUrl } = await import('../scripts/reset-test-db.mjs');
    expect(() =>
      assertTestDatabaseUrl('postgresql://careloop:secret@db:5432/careloop?schema=public'),
    ).toThrow(/must end with _test/);
  });
});