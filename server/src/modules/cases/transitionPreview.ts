import { ActorType, type Prisma, type ScreeningCase } from '@prisma/client';
import {
  transitionMatrix,
  type AvailableTransition,
  type TransitionKey,
} from '@careloop/shared';
import { record } from '../../core/audit';
import { evaluateTransition, needsDelayReason } from '../../core/stateMachine';
import { AppError } from '../../middleware/error/errorHandler';
import { withTransaction } from '../../core/withTransaction';
import { caseVisibility, type CaseActor } from './caseVisibility';
import { loadFacts } from './transitionFacts';
import type { TransitionServiceDependencies } from './transitionService';

/** Scope the case before evaluating its facts, then audit the sensitive read once. */
export async function listTransitionPreviews(
  { prisma, clock }: TransitionServiceDependencies,
  actor: CaseActor,
  caseId: string,
): Promise<AvailableTransition[]> {
  return withTransaction(prisma, async (tx) => {
    const now = clock.now();
    const row = await tx.screeningCase.findFirst({
      where: { AND: [{ id: caseId }, caseVisibility(actor, now)] },
    });
    if (!row) throw AppError.notFound('Case not found.');
    const definitions = transitionMatrix.filter(
      (item) => item.from === row.state && item.allowedRoles.some((role) => role === actor.role),
    );
    const previews = [];
    for (const definition of definitions) {
      const preview = await previewTransition(tx, row, definition.key, actor, now);
      previews.push({
        ...preview,
        transitionKey: definition.key,
        label: definition.key.replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase()),
        requiredEvidenceFields: [...definition.evidenceFields],
      });
    }
    await record(tx, {
      actorType: ActorType.USER, actorId: actor.userId, action: 'AVAILABLE_TRANSITIONS_READ',
      entityType: 'ScreeningCase', entityId: row.id,
    }, clock);
    return previews;
  });
}

async function previewTransition(
  tx: Prisma.TransactionClient,
  row: ScreeningCase,
  key: TransitionKey,
  actor: CaseActor,
  now: Date,
): Promise<Pick<AvailableTransition, 'allowed' | 'blockedBy' | 'needsDelayReason' | 'notes'>> {
  const { facts } = await loadFacts(tx, row, key, actor, { mode: 'PREVIEW', now });
  const result = evaluateTransition({
    mode: 'PREVIEW',
    transitionKey: key,
    expectedState: row.state,
    actor,
    case: { state: row.state, originProviderId: row.originProviderId },
    facts,
    now,
  });
  if (result.ok) {
    return { allowed: true, blockedBy: [], notes: result.notes, needsDelayReason: result.needsDelayReason };
  }
  const { code, details } = result;
  if (code === 'VALIDATION_ERROR' || code === 'CONFLICT') {
    throw AppError.internal('Unexpected transition preview result.');
  }
  return {
    allowed: false,
    blockedBy: [{ code, message: blockMessage(code, details) }],
    notes: [],
    needsDelayReason: needsDelayReason(key, facts),
  };
}

function blockMessage(
  code: AvailableTransition['blockedBy'][number]['code'],
  details?: Record<string, unknown>,
): string {
  switch (code) {
    case 'FORBIDDEN': return 'This role or provider cannot perform this transition.';
    case 'CONSENT_REQUIRED': return 'Active cross-provider consent is required.';
    case 'DELAY_REASON_REQUIRED': return 'A delay reason is required.';
    case 'INVALID_TRANSITION': return 'This transition is not available from the current state.';
    case 'EVIDENCE_MISSING': {
      const fact = details?.fact ?? details?.required;
      return typeof fact === 'string'
        ? `Required workflow fact is not recorded: ${fact}.`
        : 'A required workflow fact is missing.';
    }
  }
}
