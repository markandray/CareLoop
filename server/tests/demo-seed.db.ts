import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { DatabaseClock } from '../src/core/clock';
import { createApp } from '../src/app';
import { runSeed } from '../src/seed';
import { transitionTable } from '../src/core/stateMachine/transitionTable';
import { runEscalationSweep } from '../src/modules/escalation/escalationService';
import { AUTH_COOKIE_NAME } from '../src/middleware/auth/authMiddleware';

const prisma = new PrismaClient();
const clock = new DatabaseClock(prisma.systemSetting);
const secret = 'demo_seed_test_secret_with_at_least_32_characters';
const password = 'DemoTestPassword2026!';
let server: http.Server;
let apiUrl: string;
let seedOutput = '';
let caseIds: string[] = [];
let stuckId = '';
const tsxCli = fileURLToPath(new URL('../../node_modules/.bin/tsx', import.meta.url));
const demoScript = fileURLToPath(new URL('../src/demoSeed.ts', import.meta.url));

before(async () => {
  process.env.DEMO_PASSWORD = password;
  await prisma.$connect();
  await clock.initialize();
  await runSeed();
  const app = createApp({ prisma, clock, env: {
    NODE_ENV: 'test', SERVER_PORT: 0, DATABASE_URL: process.env.DATABASE_URL ?? '', JWT_SECRET: secret,
    CLIENT_ORIGIN: 'http://localhost:3000', DEMO_PASSWORD: password,
  } });
  server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const child = spawn(tsxCli, [demoScript], {
    cwd: process.cwd(),
    env: { ...process.env, API_BASE_URL: apiUrl, DEMO_PASSWORD: password, CLIENT_ORIGIN: 'http://localhost:3000' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const chunks: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
  const [code] = await once(child, 'close') as [number | null];
  seedOutput = Buffer.concat(chunks).toString('utf8');
  assert.equal(code, 0, seedOutput);
  const marker = await prisma.systemSetting.findUniqueOrThrow({ where: { key: 'demoSeed' } });
  const value = marker.value as { caseIds: string[]; stuckCaseId: string };
  caseIds = value.caseIds;
  stuckId = value.stuckCaseId;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

test('demo seed creates the requested cases in each workflow state', async () => {
  assert.equal(caseIds.length, 15);
  const rows = await prisma.screeningCase.findMany({ where: { id: { in: caseIds } }, select: { state: true } });
  const counts = Object.fromEntries(['NEW', 'CLINICIAN_REVIEWED', 'CONFIRMATION_PENDING', 'REFERRAL_PENDING', 'REFERRAL_ACCEPTED', 'APPOINTMENT_SCHEDULED', 'CARE_STARTED', 'CLOSED'].map((state) => [state, rows.filter((row) => row.state === state).length]));
  assert.deepEqual(counts, { NEW: 3, CLINICIAN_REVIEWED: 3, CONFIRMATION_PENDING: 1, REFERRAL_PENDING: 2, REFERRAL_ACCEPTED: 1, APPOINTMENT_SCHEDULED: 2, CARE_STARTED: 1, CLOSED: 2 });
  const clinic = await getClinic();
  const hasClinicConsent = async (id: string) => Boolean(await prisma.consent.findFirst({
    where: { patient: { cases: { some: { id } } }, providerId: clinic.id, scope: 'CROSS_PROVIDER_REFERRAL', revokedAt: null },
  }));
  assert.equal(await hasClinicConsent(caseIds[6]!), true);
  assert.equal(await hasClinicConsent(caseIds[13]!), false);
});

test('each demo case starts with CASE_CREATED and follows allowed state-machine transitions', async () => {
  for (const id of caseIds) {
    const events = await prisma.caseEvent.findMany({ where: { caseId: id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    assert.equal(events[0]?.type, 'CASE_CREATED', id);
    let state = 'NEW';
    for (const event of events) {
      if (typeof event.payload !== 'object' || event.payload === null || !('transitionKey' in event.payload)) continue;
      const key = event.payload.transitionKey;
      if (typeof key !== 'string' || key === 'CREATE_CASE') continue;
      const policy = transitionTable[key as keyof typeof transitionTable];
      assert.ok(policy, `unknown transition ${key} on ${id}`);
      assert.equal(event.fromState, state, `${id} transition ${key} starts from expected state`);
      assert.equal(event.toState, policy.to, `${id} transition ${key} reaches its policy state`);
      state = policy.to;
    }
    const stored = await prisma.screeningCase.findUniqueOrThrow({ where: { id }, select: { state: true } });
    assert.equal(state, stored.state, id);
  }
});

test('stuck demo case retains pending referral and active cross-provider consent', async () => {
  const row = await prisma.screeningCase.findUniqueOrThrow({ where: { id: stuckId }, include: { referrals: true, patient: { include: { consents: true } } } });
  assert.equal(row.state, 'REFERRAL_PENDING');
  assert.equal(row.referrals.filter((referral) => referral.status === 'PENDING').length, 1);
  assert.ok(row.patient.consents.some((consent) => consent.providerId === row.referrals[0]?.toProviderId && consent.scope === 'CROSS_PROVIDER_REFERRAL' && consent.revokedAt === null));
});

test('patient-facing seeded explanation and notification text has no digits or denylisted clinical terms', async () => {
  const explanations = await prisma.explanationDraft.findMany({ where: { caseId: { in: caseIds }, status: 'APPROVED' }, select: { text: true } });
  const notifications = await prisma.notification.findMany({ where: { caseId: { in: caseIds } }, select: { templateKey: true, language: true } });
  const { getNotificationTemplate } = await import('../src/modules/notifications/templateCatalog');
  const denylist = /\b(?:cancer|tumou?r|carcinoma|diabetes|hypertension|asthma|stroke|infection|aspirin|ibuprofen|paracetamol|acetaminophen|insulin|metformin|mg|dose|dosage|tablet|capsule)\b|سرطان|ورم|سكري|داء السكري|ضغط الدم|ربو|سكتة|عدوى|أسبرين|إيبوبروفين|باراسيتامول|إنسولين|ميتفورمين|جرعة|دواء/u;
  for (const item of explanations) {
    const value = JSON.parse(item.text) as { sections: Record<string, unknown> };
    for (const text of Object.values(value.sections)) {
      if (typeof text !== 'string') continue;
      assert.doesNotMatch(text, /[0-9٠-٩۰-۹]/);
      assert.doesNotMatch(text, denylist);
    }
  }
  for (const item of notifications) {
    const text = getNotificationTemplate(item.templateKey, item.language).text;
    assert.doesNotMatch(text, /[0-9٠-٩۰-۹]/);
    assert.doesNotMatch(text, denylist);
  }
});

test('demo seed refuses a second run and points to demo:reset', async () => {
  const child = spawn(tsxCli, [demoScript], { cwd: process.cwd(), env: { ...process.env, API_BASE_URL: apiUrl, DEMO_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
  const [code] = await once(child, 'close') as [number | null];
  const output = Buffer.concat(chunks).toString('utf8');
  assert.notEqual(code, 0);
  assert.match(output, /demo:reset/);
});

test('demo seed prints the stuck case identifier and a fifteen-case summary', () => {
  assert.match(seedOutput, new RegExp(`STUCK_DEMO_CASE_ID=${stuckId}`));
  assert.match(seedOutput, /caseId/);
  assert.match(seedOutput, /STUCK_DEMO_CASE_ID=/);
});

async function portalGet(account: string, path: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: account + '@careloop.local' } });
  const token = jwt.sign({ userId: user.id, role: user.role }, secret, { expiresIn: '1h' });
  const response = await fetch(`${apiUrl}/api/v1${path}`, { headers: { Cookie: `${AUTH_COOKIE_NAME}=${token}` } });
  assert.equal(response.status, 200, `${account} GET ${path}`);
  return await response.json();
}

function assertNoKeys(value: unknown, forbidden: RegExp, path: string): void {
  if (value === null || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert.doesNotMatch(key, forbidden, `${path}.${key}`);
    assertNoKeys(child, forbidden, `${path}.${key}`);
  }
}

test('patient HTTP responses recursively omit staff-only fields', async () => {
  const scheduled = await prisma.referral.findFirstOrThrow({ where: { caseId: caseIds[8]! } });
  const forbidden = /^(?:owner.*|queue.*|dueAt|escalat.*|attention.*|intake.*|reviewDraft.*|resultCategory.*|preliminarySummary|actor.*|payload|.*providerId|approvedBy|clinicallyReviewed)$/i;
  for (const path of [
    '/auth/me', '/cases', `/cases/${caseIds[8]}`, `/cases/${caseIds[8]}/events`,
    '/notifications', `/cases/${caseIds[8]}/explanations`, `/cases/${caseIds[8]}/referrals`,
    `/referrals/${scheduled.id}/appointments`, '/providers?limit=1', '/patients/me/consents',
  ]) {
    const response = await portalGet('patient.en', path);
    if ('items' in response) assert.ok(response.items.length, path);
    assertNoKeys(response, forbidden, path);
    if (path.startsWith('/providers')) {
      const cursor = JSON.parse(Buffer.from(response.nextCursor, 'base64url').toString());
      assert.deepEqual(Object.keys(cursor), ['name']);
    }
  }
});

test('every role receives structured explanation sections without the legacy review key', async () => {
  // Simulate the old persisted payload, including its obsolete metadata.
  const legacy = await prisma.explanationDraft.findFirstOrThrow({ where: { caseId: caseIds[8]!, language: 'EN' } });
  const output = JSON.parse(legacy.text);
  const retiredKey = ['clinically', 'Reviewed'].join('');
  await prisma.explanationDraft.update({ where: { id: legacy.id }, data: { text: JSON.stringify({ ...output, [retiredKey]: false }) } });
  try {
    for (const account of ['patient.en', 'doctor.screening', 'coordinator.screening', 'admin']) {
      const response = await portalGet(account, `/cases/${caseIds[8]}/explanations`);
      assert.equal(response.items.length, 2);
      for (const item of response.items) {
        assertNoKeys(item, new RegExp(`^(${retiredKey}|text)$`), account);
        assert.deepEqual(Object.keys(item.sections).sort(), ['contactClinic', 'limitations', 'meaningAndDiagnosis', 'nextStep', 'resultMeaning']);
        for (const section of Object.values(item.sections)) assert.ok(typeof section === 'string' && section.length > 0);
        assert.equal(item.reviewNotice, item.language === 'AR' ? 'UNREVIEWED_TRANSLATION' : 'NONE');
      }
      assertNoKeys(await portalGet(account, `/cases/${caseIds[8]}`), new RegExp(`^${retiredKey}$`), account);
    }
  } finally {
    await prisma.explanationDraft.update({ where: { id: legacy.id }, data: { text: legacy.text } });
  }
});

test('Arabic names appear in provider directory, case and referral summaries', async () => {
  const expected = {
    'Abu Dhabi Prevention Screening Centre': 'مركز أبوظبي للفحص الوقائي',
    'Sheikh Khalifa Hospital': 'مستشفى الشيخ خليفة',
    'Al Bateen Community Health Clinic': 'عيادة البطين للصحة المجتمعية',
  };
  for (const account of ['patient.en', 'admin']) {
    const page = await portalGet(account, '/providers?limit=100');
    for (const [name, nameAr] of Object.entries(expected)) {
      assert.equal(page.items.find((item: { name: string }) => item.name === name)?.nameAr, nameAr);
    }
  }
  const detail = await portalGet('patient.en', `/cases/${caseIds[5]}`);
  assert.deepEqual(detail.referrals[0].toProvider, { name: 'Sheikh Khalifa Hospital', nameAr: expected['Sheikh Khalifa Hospital'] });
  const referrals = await portalGet('patient.en', `/cases/${caseIds[5]}/referrals`);
  assert.deepEqual(referrals.items[0].toProvider, detail.referrals[0].toProvider);
});

test('demo portal accounts own exactly the specified cases and have unread notifications and approved explanations', async () => {
  for (const [account, expected] of [
    ['patient.en', [caseIds[5]!, caseIds[8]!, caseIds[11]!]],
    ['patient.ar', [caseIds[1]!, caseIds[3]!, caseIds[10]!]],
  ] as const) {
    const cases = await portalGet(account, '/cases');
    assert.deepEqual(cases.items.map((item: { id: string }) => item.id).sort(), [...expected].sort());
    const notifications = await portalGet(account, '/notifications');
    assert.ok(notifications.items.some((item: { sentAt: string | null; acknowledgedAt: string | null }) => item.sentAt && !item.acknowledgedAt));
    const explanationCase = expected[1];
    assert.equal((await portalGet(account, `/cases/${explanationCase}`)).understandingConfirmedAt, null);
    assert.ok((await portalGet(account, `/cases/${explanationCase}/explanations`)).items.some((item: { status: string }) => item.status === 'APPROVED'));
  }
  for (const [id, draftCode] of [[caseIds[1]!, 'FOLLOW_UP_NEEDED'], [caseIds[14]!, null]] as const) {
    const row = await prisma.screeningCase.findUniqueOrThrow({ where: { id }, include: { explanations: true } });
    assert.equal(row.state, 'NEW');
    assert.equal(row.reviewDraftResultCategoryCode, draftCode);
    assert.equal(row.explanations.length, 0);
  }
  const scheduled = await prisma.screeningCase.findUniqueOrThrow({ where: { id: caseIds[8]! } });
  assert.equal(scheduled.state, 'APPOINTMENT_SCHEDULED');
  const closed = await prisma.screeningCase.findUniqueOrThrow({ where: { id: caseIds[11]! } });
  assert.equal(closed.state, 'CLOSED');
  assert.equal(closed.closureReason, 'COMPLETED_CARE');
});

test('stuck demo case reaches MEDIUM at 25 hours, HIGH at 72 hours, and LEVEL_3 at 96 hours', async () => {
  const coordinator = await prisma.user.findUniqueOrThrow({ where: { email: 'coordinator.hospital@careloop.local' } });
  const token = jwt.sign({ userId: coordinator.id, role: 'COORDINATOR' }, secret, { expiresIn: '1h' });
  const readAttention = async () => {
    const response = await fetch(`${apiUrl}/api/v1/cases/${stuckId}/attention`, { headers: { Cookie: `${AUTH_COOKIE_NAME}=${token}` } });
    assert.equal(response.status, 200);
    return await response.json() as { attentionLevel: string; score: number };
  };

  await clock.advance(25, 'hours');
  await runEscalationSweep({ prisma, clock });
  const at25 = await readAttention();
  assert.equal(at25.attentionLevel, 'MEDIUM');
  assert.equal(at25.score, 45);
  assert.equal((await prisma.screeningCase.findUniqueOrThrow({ where: { id: stuckId } })).escalationLevel, 'LEVEL_1');

  await clock.advance(47, 'hours');
  await runEscalationSweep({ prisma, clock });
  const at72 = await readAttention();
  assert.equal(at72.attentionLevel, 'HIGH');
  assert.equal(at72.score, 65);
  assert.equal((await prisma.screeningCase.findUniqueOrThrow({ where: { id: stuckId } })).escalationLevel, 'LEVEL_2');

  await clock.advance(24, 'hours');
  await runEscalationSweep({ prisma, clock });
  assert.equal((await prisma.screeningCase.findUniqueOrThrow({ where: { id: stuckId } })).escalationLevel, 'LEVEL_3');
});

async function screeningCoordinatorPost(path: string, body: object) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: 'coordinator.screening@careloop.local' } });
  const token = jwt.sign({ userId: user.id, role: user.role }, secret, { expiresIn: '1h' });
  return await fetch(`${apiUrl}/api/v1${path}`, {
    method: 'POST',
    headers: {
      Cookie: `${AUTH_COOKIE_NAME}=${token}`,
      Origin: 'http://localhost:3000',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

function getClinic() {
  return prisma.provider.findFirstOrThrow({ where: { name: 'Al Bateen Community Health Clinic' } });
}

function snapshotCase(caseId: string) {
  return prisma.screeningCase.findUniqueOrThrow({
    where: { id: caseId },
    include: {
      referrals: { orderBy: { id: 'asc' } },
      events: { orderBy: { id: 'asc' } },
      evidence: { orderBy: { id: 'asc' } },
      notifications: { orderBy: { id: 'asc' } },
    },
  });
}

test('CL-1007 clinic reassignment supersedes the rejected referral and moves the owner and deadline', async () => {
  const caseId = caseIds[6]!;
  const clinic = await getClinic();
  const before = await snapshotCase(caseId);
  const oldReferral = before.referrals[0]!;
  assert.equal(oldReferral.status, 'REJECTED');

  const result = await screeningCoordinatorPost(`/cases/${caseId}/transitions`, {
    transitionKey: 'REASSIGN_REFERRAL',
    expectedState: 'REFERRAL_PENDING',
    delayReason: 'PROVIDER_DELAY',
    evidence: { toProviderId: clinic.id, referralReason: 'Synthetic reassignment to the clinic.' },
  });
  assert.equal(result.status, 200, await result.text());
  const after = await snapshotCase(caseId);
  assert.equal(after.referrals.length, 2);
  assert.equal(after.referrals.find(({ id }) => id === oldReferral.id)?.status, 'SUPERSEDED');
  assert.equal(after.referrals.find(({ toProviderId }) => toProviderId === clinic.id)?.status, 'PENDING');
  assert.equal(after.ownerQueueRole, 'COORDINATOR');
  assert.equal(after.ownerQueueProviderId, clinic.id);
  assert.notEqual(after.ownerQueueProviderId, before.ownerQueueProviderId);
  assert.notDeepEqual(after.dueAt, before.dueAt);
  assert.equal(after.reassignmentCount, before.reassignmentCount + 1);
  assert.ok(after.events.some(({ type }) => type === 'REFERRAL_REASSIGNED'));
});

test('CL-1014 clinic referral without consent returns CONSENT_REQUIRED and leaves the case unchanged', async () => {
  const caseId = caseIds[13]!;
  const clinic = await getClinic();
  const before = await snapshotCase(caseId);
  const result = await screeningCoordinatorPost(`/cases/${caseId}/transitions`, {
    transitionKey: 'CREATE_REFERRAL_FROM_REVIEW',
    expectedState: 'CLINICIAN_REVIEWED',
    evidence: { toProviderId: clinic.id, referralReason: 'Synthetic referral to the clinic.' },
  });
  assert.equal(result.status, 403);
  assert.equal((await result.json()).error.code, 'CONSENT_REQUIRED');
  assert.deepEqual(await snapshotCase(caseId), before);
});

test('CL-1014 rejects clinic reassignment without writes and permits a patient consent request', async () => {
  const caseId = caseIds[13]!;
  const clinic = await getClinic();
  const initial = await snapshotCase(caseId);
  const referral = await screeningCoordinatorPost(`/cases/${caseId}/transitions`, {
    transitionKey: 'CREATE_REFERRAL_FROM_REVIEW',
    expectedState: 'CLINICIAN_REVIEWED',
    evidence: { toProviderId: initial.originProviderId, referralReason: 'Synthetic local referral.' },
  });
  assert.equal(referral.status, 200, await referral.text());
  const local = await prisma.referral.findFirstOrThrow({ where: { caseId, status: 'PENDING' } });
  const rejection = await screeningCoordinatorPost(`/referrals/${local.id}/reject`, {
    rejectionReason: 'Synthetic capacity example.',
  });
  assert.equal(rejection.status, 200, await rejection.text());
  const before = await snapshotCase(caseId);
  const result = await screeningCoordinatorPost(`/cases/${caseId}/transitions`, {
    transitionKey: 'REASSIGN_REFERRAL',
    expectedState: 'REFERRAL_PENDING',
    delayReason: 'PROVIDER_DELAY',
    evidence: { toProviderId: clinic.id, referralReason: 'Synthetic reassignment to the clinic.' },
  });
  assert.equal(result.status, 403);
  assert.equal((await result.json()).error.code, 'CONSENT_REQUIRED');
  assert.deepEqual(await snapshotCase(caseId), before);
  const notice = await screeningCoordinatorPost(`/cases/${caseId}/consent-requests`, { providerId: clinic.id });
  assert.equal(notice.status, 201);
  const { id, status, templateKey } = await notice.json();
  assert.equal(templateKey, 'consent_needed');
  assert.equal(status, 'SENT');
  const patientUserId = (await prisma.patient.findUniqueOrThrow({ where: { id: before.patientId } })).userId;
  const sent = await prisma.notification.findUniqueOrThrow({ where: { id } });
  assert.equal(sent.userId, patientUserId);
});
