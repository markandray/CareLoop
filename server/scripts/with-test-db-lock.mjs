/**
 * Run the database test pipeline under a session-level PostgreSQL advisory lock
 * so two `npm run test:db` runs cannot use `careloop_test` at the same time.
 *
 * Why a separate process and a maintenance database:
 * - The reset step drops and recreates `careloop_test`, so the lock must live on
 *   a different database (`postgres` by default). Advisory locks are scoped to a
 *   database, so both runs must use the same maintenance database to collide.
 * - The lock is session-level and held by a single pinned connection for as long
 *   as this process runs. If the run crashes, the session ends and PostgreSQL
 *   releases the lock automatically, so no stale lock can survive.
 *
 * The pure parts (key, message, maintenance URL) are exported for unit tests in
 * `server/tests/test-db-lock.test.ts`. The lock itself needs a real database.
 */
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { assertTestDatabaseUrl } from './reset-test-db.mjs';

/** Fixed 64-bit advisory lock key. Stable across runs and machines. */
export const TEST_DB_ADVISORY_LOCK_KEY = 728195301;

/** Exact message required when another test:db run already holds the lock. */
export const TEST_DB_LOCK_BUSY_MESSAGE =
  'Another test:db run is already using careloop_test. Wait for it or stop it.';

/**
 * Build the URL for the maintenance database that holds the advisory lock.
 * `connection_limit=1` pins Prisma to one connection so the acquire and the
 * release run in the same session.
 */
export function maintenanceDatabaseUrl(databaseUrl, maintenanceDatabase = 'postgres') {
  const parsed = new URL(databaseUrl);
  parsed.pathname = `/${maintenanceDatabase}`;
  parsed.searchParams.set('connection_limit', '1');
  return parsed.toString();
}

function runStep(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('error', (error) => {
      console.error(error instanceof Error ? error.message : error);
      resolve(1);
    });
    child.on('close', (code, signal) => {
      if (signal) {
        console.error(`test:db step "${command}" stopped by signal ${signal}.`);
        resolve(1);
        return;
      }
      resolve(code ?? 1);
    });
  });
}

async function runPipeline() {
  // Keep the order identical to the previous test:db script: reset the guarded
  // test database, apply migrations, then run the serial node:test suite.
  const steps = [
    ['node', ['scripts/reset-test-db.mjs']],
    ['npx', ['prisma', 'migrate', 'deploy']],
    ['npx', ['tsx', '--test', '--test-concurrency=1', 'src/**/*.test.ts', 'tests/*.db.ts']],
  ];
  for (const [command, args] of steps) {
    const code = await runStep(command, args);
    if (code !== 0) return code;
  }
  return 0;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL ?? '';
  // Keep the existing `_test` name guard before touching any database.
  const testDatabaseName = assertTestDatabaseUrl(databaseUrl);
  const { PrismaClient } = await import('@prisma/client');

  const prisma = new PrismaClient({
    datasources: { db: { url: maintenanceDatabaseUrl(databaseUrl) } },
  });

  let lockHeld = false;
  try {
    const rows = await prisma.$queryRawUnsafe(
      'SELECT pg_try_advisory_lock($1::bigint) AS locked',
      String(TEST_DB_ADVISORY_LOCK_KEY),
    );
    lockHeld = Boolean(rows?.[0]?.locked);
    if (!lockHeld) {
      console.error(TEST_DB_LOCK_BUSY_MESSAGE);
      process.exitCode = 1;
      return;
    }

    console.log(`Acquired test:db advisory lock for "${testDatabaseName}".`);
    process.exitCode = await runPipeline();
  } finally {
    if (lockHeld) {
      try {
        await prisma.$queryRawUnsafe(
          'SELECT pg_advisory_unlock($1::bigint)',
          String(TEST_DB_ADVISORY_LOCK_KEY),
        );
      } catch (error) {
        // A failed explicit unlock is safe: closing the session releases the lock.
        console.error(
          error instanceof Error ? error.message : 'Failed to release test:db advisory lock.',
        );
      }
    }
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'test:db lock runner failed.');
    process.exitCode = 1;
  });
}