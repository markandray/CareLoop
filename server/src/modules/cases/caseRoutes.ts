import { ReferralPatientSchema } from '@careloop/shared';
import { projectPatientReferral } from './caseProjection';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  CaseEventType,
  ActorType,
  ConsentScope,
  type PrismaClient,
  EvidenceKind,
} from '@prisma/client';
import {
  CaseTransitionResponseSchema,
  CreateCaseRequestSchema,
  CaseListQuerySchema,
  CursorQuerySchema,
  TransitionRequestSchema,
  ConfirmUnderstandingRequestSchema,
  ConsentRequestNotificationRequestSchema,
  GenerateExplanationsRequestSchema,
  ApproveExplanationRequestSchema,
  ReviewDraftRequestSchema,
  ReferralDtoSchema,
  makeCursorPageSchema,
  type TransitionRequest,
  DeclineCareRequestSchema,
  ConfirmatoryResultRequestSchema,
  EvidenceDtoSchema,
  EvidenceCursorPageSchema,
  CoordinatorEvidenceDtoSchema,
  CoordinatorEvidenceCursorPageSchema,
  CoordinatorEvidenceKindSchema,
  AvailableTransitionsResponseSchema,
  TransitionEvidenceSchemas,
  transitionMatrix,
  type TransitionKey,
} from '@careloop/shared';
import type { Clock } from '../../core/clock';
import { requireRole } from '../../middleware/role/roleMiddleware';
import { validateBody, validateQuery } from '../../middleware/validate/validateRequest';
import { caseDetailInclude, projectPatientCaseEvent, projectStaffCaseEvent } from './caseProjection';
import { createCase, getCase, listCaseEvents, listCases } from './caseService';
import { executeTransition } from './transitionService';
import type { CaseActor } from './caseVisibility';
import { withTransaction } from '../../core/withTransaction';
import { appendEvent } from '../../core/eventLog';
import { record } from '../../core/audit';
import { AppError } from '../../middleware/error/errorHandler';
import { queueNotification } from '../notifications/notificationService';
import { toNotificationDto } from '../notifications/notificationRoutes';
import { hashExplanationInput } from '../explanation/provider';
import { CaseState } from '@prisma/client';
import { caseVisibility } from './caseVisibility';
import { TemplateExplanationProvider } from '../explanation/provider';
import { generateValidatedExplanation, isSafePatientDoctorNote } from '../explanation/validator';
import { nextSteps, resultCategories } from '../explanation/catalog';
import { loadFacts } from './transitionFacts';
import { evaluateTransition } from '../../core/stateMachine/evaluateTransition';

export function createCaseRouter(
  prisma: PrismaClient,
  clock: Clock,
  authenticate: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
): Router {
  const router = Router();
  router.use(authenticate);

  router.post(
    '/',
    requireRole('DOCTOR', 'ADMIN'),
    validateBody(CreateCaseRequestSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const actor = toCaseActor(req);
        const createdCase = await createCase(
          { prisma, clock },
          actor,
          req.body.evidence,
        );
        const eventRecord = await prisma.caseEvent.findFirstOrThrow({
          where: { caseId: createdCase.id, type: CaseEventType.CASE_CREATED },
          include: { actor: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
        const response = CaseTransitionResponseSchema.parse({
          case: createdCase,
          event: projectStaffCaseEvent(eventRecord),
        });
        res.status(201).json(response);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/:id/confirmatory-results', requireRole('DOCTOR'), validateBody(ConfirmatoryResultRequestSchema), async (req, res, next) => {
    try {
      const result = await withTransaction(prisma, async (tx) => {
        const id = caseIdParam(req);
        const row = await tx.screeningCase.findFirst({ where: { id, originProviderId: req.user!.providerId ?? '00000000-0000-0000-0000-000000000000' }, select: { id: true, state: true } });
        if (!row) throw AppError.notFound('Case not found.');
        if (row.state !== CaseState.CONFIRMATION_PENDING) throw new AppError(409, 'INVALID_TRANSITION', 'Confirmatory results can only be recorded while confirmation is pending.');
        const now = clock.now();
        const evidence = await tx.evidence.create({ data: { caseId: row.id, kind: EvidenceKind.CONFIRMATORY_RESULT, recordedBy: req.user!.id, details: { outcome: req.body.outcome, note: req.body.note }, createdAt: now } });
        const event = await appendEvent(tx, { caseId: row.id, type: CaseEventType.CONFIRMATORY_RESULT_RECORDED, actorType: ActorType.USER, actorId: req.user!.id, payload: { outcome: req.body.outcome } }, clock);
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'CONFIRMATORY_RESULT_RECORDED', entityType: 'ScreeningCase', entityId: row.id }, clock);
        return { evidence, eventId: event.id };
      });
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { caseId: _omitCaseId, ...evidenceForDto } = result.evidence;
      res.status(201).json({ evidence: EvidenceDtoSchema.parse({ ...evidenceForDto, createdAt: result.evidence.createdAt.toISOString() }), eventId: result.eventId });
    } catch (error) { next(error); }
  });

  router.post(
    '/:id/transitions',
    requireRole('DOCTOR', 'COORDINATOR'),
    validateBody(TransitionRequestSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const response = await executeTransition(
          { prisma, clock },
          toCaseActor(req),
          caseIdParam(req),
          TransitionRequestSchema.parse(req.body) as TransitionRequest,
        );
        res.status(200).json(CaseTransitionResponseSchema.parse(response));
      } catch (error) {
        next(error);
      }
    },
  );

  router.put('/:id/review-draft', requireRole('DOCTOR'), validateBody(ReviewDraftRequestSchema), async (req, res, next) => {
    try {
      const now = clock.now();
      const fields = ReviewDraftRequestSchema.parse(req.body);
      const result = await withTransaction(prisma, async (tx) => {
        const row = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseIdParam(req), originProviderId: req.user!.providerId ?? '00000000-0000-0000-0000-000000000000' }, caseVisibility(toCaseActor(req), now)] } });
        if (!row) throw AppError.notFound('Case not found.');
        if (row.state !== CaseState.NEW) throw new AppError(409, 'INVALID_TRANSITION', 'Review drafts can only be changed while the case is NEW.');
        await tx.screeningCase.update({ where: { id: row.id }, data: {
          reviewDraftSummary: resultCategories[fields.resultCategoryCode].EN,
          reviewDraftNextStep: nextSteps[fields.nextStepCode].EN,
          reviewDraftResultCategoryCode: fields.resultCategoryCode,
          reviewDraftNextStepCode: fields.nextStepCode,
          reviewDraftUrgencyLabel: fields.urgencyLabel,
          reviewRoute: fields.route,
          reviewDraftDoctorNote: fields.doctorNote ?? null,
          updatedAt: now,
        } });
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'REVIEW_DRAFT_SAVED', entityType: 'ScreeningCase', entityId: row.id }, clock);
        return { ...fields, inputHash: hashExplanationInput(fields), updatedAt: now.toISOString() };
      });
      res.status(200).json({ reviewDraft: result });
    } catch (error) { next(error); }
  });

  router.post('/:id/explanations/generate', requireRole('DOCTOR'), validateBody(GenerateExplanationsRequestSchema), async (req, res, next) => {
    try {
      const now = clock.now();
      const caseId = caseIdParam(req);
      const result = await withTransaction(prisma, async (tx) => {
        // Serialize generation per case so concurrent requests cannot both observe
        // a missing language draft and create duplicate bilingual sets.
        await tx.$queryRaw`SELECT "id" FROM "ScreeningCase" WHERE "id" = ${caseId} FOR UPDATE`;
        const row = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseId, originProviderId: req.user!.providerId ?? '00000000-0000-0000-0000-000000000000' }, caseVisibility(toCaseActor(req), now)] } });
        if (!row) throw AppError.notFound('Case not found.');
        const fields = ReviewDraftRequestSchema.safeParse({
          resultCategoryCode: row.reviewDraftResultCategoryCode,
          nextStepCode: row.reviewDraftNextStepCode,
          urgencyLabel: row.reviewDraftUrgencyLabel,
          route: row.reviewRoute,
          ...(row.reviewDraftDoctorNote !== null ? { doctorNote: row.reviewDraftDoctorNote } : {}),
        });
        if (!fields.success) throw new AppError(422, 'EVIDENCE_MISSING', 'A complete review draft is required.');
        const inputHash = hashExplanationInput(fields.data);
        const existing = await tx.explanationDraft.findMany({ where: { caseId, inputHash, language: { in: ['EN', 'AR'] } }, orderBy: { createdAt: 'asc' } });
        const currentLanguages = new Set(existing.map((item) => item.language));
        if (!currentLanguages.has('EN') || !currentLanguages.has('AR')) {
          const provider = new TemplateExplanationProvider();
          const outputs = (['EN', 'AR'] as const).map((language) => generateValidatedExplanation(provider, fields.data, language).output);
          await tx.explanationDraft.createMany({ data: outputs.filter((output) => !currentLanguages.has(output.language)).map((output) => ({
            caseId, language: output.language, source: 'TEMPLATE', status: 'DRAFT', inputHash, text: JSON.stringify(output), createdAt: now, updatedAt: now,
          })) });
          await appendEvent(tx, { caseId, type: CaseEventType.EXPLANATION_GENERATED, actorType: ActorType.USER, actorId: req.user!.id, payload: { inputHash, languages: ['EN', 'AR'] } }, clock);
          await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'EXPLANATION_GENERATED', entityType: 'ScreeningCase', entityId: caseId }, clock);
        }
        return tx.explanationDraft.findMany({ where: { caseId, inputHash, language: { in: ['EN', 'AR'] } }, orderBy: { language: 'asc' } });
      });
      res.status(200).json({ explanations: result.map((item) => explanationResponse(item, true, true)) });
    } catch (error) { next(error); }
  });

  router.get('/:id/explanations', async (req, res, next) => {
    try {
      const now = clock.now();
      const caseId = caseIdParam(req);
      const result = await withTransaction(prisma, async (tx) => {
        const row = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseId }, caseVisibility(toCaseActor(req), now)] } });
        if (!row) throw AppError.notFound('Case not found.');
        const fields = draftFields(row);
        const currentHash = fields ? hashExplanationInput(fields) : null;
        const all = await tx.explanationDraft.findMany({ where: { caseId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
        const staffDoctor = req.user?.role === 'DOCTOR' && req.user.providerId === row.originProviderId;
        const visible = staffDoctor ? all : all.filter((item) => item.status === 'APPROVED' && item.inputHash === currentHash);
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'EXPLANATIONS_READ', entityType: 'ScreeningCase', entityId: caseId }, clock);
        return visible.map((item) => explanationResponse(item, item.inputHash === currentHash, staffDoctor));
      });
      res.status(200).json({ items: result });
    } catch (error) { next(error); }
  });

  router.post('/:id/explanations/:explanationId/approve', requireRole('DOCTOR'), validateBody(ApproveExplanationRequestSchema), async (req, res, next) => {
    try {
      const now = clock.now();
      const caseId = caseIdParam(req);
      const explanationId = Array.isArray(req.params.explanationId) ? req.params.explanationId[0] ?? '' : req.params.explanationId;
      const dto = await withTransaction(prisma, async (tx) => {
        const row = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseId, originProviderId: req.user!.providerId ?? '00000000-0000-0000-0000-000000000000' }, caseVisibility(toCaseActor(req), now)] } });
        if (!row) throw AppError.notFound('Case not found.');
        const fields = draftFields(row);
        const currentHash = fields ? hashExplanationInput(fields) : null;
        const explanation = await tx.explanationDraft.findFirst({ where: { id: explanationId, caseId } });
        if (!explanation) throw AppError.notFound('Explanation not found.');
        if (explanation.status !== 'DRAFT' || explanation.inputHash !== currentHash) throw AppError.conflict('Only a current draft explanation can be approved.');
        const updated = await tx.explanationDraft.update({ where: { id: explanation.id }, data: { status: 'APPROVED', approvedBy: req.user!.id, approvedAt: now, updatedAt: now } });
        await appendEvent(tx, { caseId, type: CaseEventType.EXPLANATION_APPROVED, actorType: ActorType.USER, actorId: req.user!.id, payload: { explanationId: explanation.id, language: explanation.language, inputHash: explanation.inputHash } }, clock);
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'EXPLANATION_APPROVED', entityType: 'ExplanationDraft', entityId: explanation.id }, clock);
        return explanationResponse(updated, true, true);
      });
      res.status(200).json({ explanation: dto });
    } catch (error) { next(error); }
  });

  router.post('/:id/understanding', requireRole('PATIENT'), validateBody(ConfirmUnderstandingRequestSchema), async (req, res, next) => {
    try {
      const caseId = caseIdParam(req);
      const result = await withTransaction(prisma, async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "ScreeningCase" WHERE "id" = ${caseId} FOR UPDATE`;
        const caseRecord = await tx.screeningCase.findFirst({ where: { id: caseId, patient: { is: { userId: req.user!.id } } }, select: { id: true, state: true, understandingConfirmedAt: true } });
        if (!caseRecord) throw AppError.notFound('Case not found.');
        const explanation = await tx.explanationDraft.findFirst({ where: { id: req.body.explanationId, caseId, status: 'APPROVED' }, select: { id: true } });
        if (!explanation) throw AppError.validation('An approved explanation for this case is required.');
        if (caseRecord.understandingConfirmedAt) throw AppError.conflict('Understanding has already been confirmed.');
        const now = clock.now();
        await tx.screeningCase.update({ where: { id: caseId }, data: { understandingConfirmedAt: now } });
        const event = await appendEvent(tx, { caseId, type: CaseEventType.UNDERSTANDING_CONFIRMED, actorType: ActorType.USER, actorId: req.user!.id, payload: { explanationId: explanation.id } }, clock);
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'UNDERSTANDING_CONFIRMED', entityType: 'ScreeningCase', entityId: caseId }, clock);
        return { eventId: event.id };
      });
      const patientCase = await getCase({ prisma, clock }, toCaseActor(req), caseId);
      const event = 'events' in patientCase ? patientCase.events.find((item) => item.id === result.eventId) : undefined;
      if (!event) throw AppError.internal('Understanding event projection was not available.');
      res.status(200).json({ case: patientCase, event });
    } catch (error) { next(error); }
  });

  router.post('/:id/decline-care', requireRole('PATIENT'), validateBody(DeclineCareRequestSchema), async (req, res, next) => {
    try {
      const caseId = caseIdParam(req);
      const result = await withTransaction(prisma, async (tx) => {
        const row = await tx.screeningCase.findFirst({ where: { id: caseId, patient: { is: { userId: req.user!.id } } }, select: { id: true, state: true, closureReason: true } });
        if (!row) throw AppError.notFound('Case not found.');
        if (row.state === CaseState.CLOSED) throw AppError.conflict('Closed cases cannot record a care decline.');
        const prior = await tx.caseEvent.findFirst({ where: { caseId, type: CaseEventType.CARE_DECLINED_BY_PATIENT }, select: { id: true } });
        if (prior) throw AppError.conflict('Care has already been declined for this case.');
        const event = await appendEvent(tx, { caseId, type: CaseEventType.CARE_DECLINED_BY_PATIENT, actorType: ActorType.USER, actorId: req.user!.id, fromState: row.state, toState: row.state, payload: { reason: req.body.reason } }, clock);
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'CARE_DECLINED_BY_PATIENT', entityType: 'ScreeningCase', entityId: caseId }, clock);
        const withActor = await tx.caseEvent.findUniqueOrThrow({ where: { id: event.id }, include: { actor: true } });
        const projected = projectPatientCaseEvent(withActor, row.state, row.closureReason);
        if (!projected) throw AppError.internal('Care decline event projection was not available.');
        return projected;
      });
      res.status(200).json({ event: result });
    } catch (error) { next(error); }
  });

  router.post('/:id/consent-requests', requireRole('DOCTOR', 'COORDINATOR'), validateBody(ConsentRequestNotificationRequestSchema), async (req, res, next) => {
    try {
      const caseId = caseIdParam(req);
      const notification = await withTransaction(prisma, async (tx) => {
        const caseRecord = await tx.screeningCase.findFirst({ where: { id: caseId, originProviderId: req.user!.providerId ?? '00000000-0000-0000-0000-000000000000' }, select: { id: true, patientId: true } });
        if (!caseRecord) throw AppError.notFound('Case not found.');
        const provider = await tx.provider.findUnique({ where: { id: req.body.providerId }, select: { id: true } });
        if (!provider) throw AppError.notFound('Provider not found.');
        if (await tx.consent.findFirst({ where: { patientId: caseRecord.patientId, providerId: provider.id, scope: ConsentScope.CROSS_PROVIDER_REFERRAL, OR: [{ revokedAt: null }, { revokedAt: { gt: clock.now() } }] }, select: { id: true } })) {
          throw AppError.conflict('Active consent already exists for this provider.');
        }
        const created = await queueNotification(tx, clock, { caseId, templateKey: 'consent_needed', actor: { actorType: ActorType.USER, actorId: req.user!.id } });
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'CONSENT_REQUESTED', entityType: 'Notification', entityId: created.id }, clock);
        return created;
      });
      res.status(201).json(toNotificationDto(notification));
    } catch (error) { next(error); }
  });

  router.get(
    '/',
    validateQuery(CaseListQuerySchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const page = await listCases(
          { prisma, clock },
          toCaseActor(req),
          CaseListQuerySchema.parse(req.query),
        );
        res.status(200).json(page);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/:id/available-transitions', requireRole('DOCTOR', 'COORDINATOR'), async (req, res, next) => {
    try {
      const actor = toCaseActor(req);
      const rows = await withTransaction(prisma, async (tx) => {
        const now = clock.now();
        const row = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseIdParam(req) }, caseVisibility(actor, now)] }, include: caseDetailInclude });
        if (!row) throw AppError.notFound('Case not found.');
        const definitions = transitionMatrix.filter((item) => item.from === row.state && item.allowedRoles.some((role) => role === actor.role));
        const previews = [];
        for (const definition of definitions) {
          const key = definition.key as TransitionKey;
          const evidence = previewEvidence(key, definition.evidenceFields, row);
          const loaded = await loadFacts(tx, row, key, { userId: actor.userId, role: actor.role, providerId: actor.providerId }, { now, evidence });
          const evaluated = evaluateTransition({ transitionKey: key, expectedState: row.state, actor: { userId: actor.userId, role: actor.role, providerId: actor.providerId }, case: { state: row.state, originProviderId: row.originProviderId, ownerUserId: row.ownerUserId, intakeUrgency: row.intakeUrgency, urgencyLabel: row.urgencyLabel, receivingProviderId: loaded.currentReferral?.toProviderId }, facts: loaded.facts, evidence, delayReason: key === 'RESCHEDULE_APPOINTMENT' ? 'APPOINTMENT_RESCHEDULED' : undefined, now });
          const blockedBy = evaluated.ok ? [] : [{ code: (evaluated.code === 'VALIDATION_ERROR' || evaluated.code === 'CONFLICT' ? 'EVIDENCE_MISSING' : evaluated.code) as 'FORBIDDEN' | 'EVIDENCE_MISSING' | 'CONSENT_REQUIRED' | 'DELAY_REASON_REQUIRED' | 'INVALID_TRANSITION', message: blockMessage(evaluated.code, evaluated.details) }];
          previews.push({ transitionKey: key, label: key.replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase()), allowed: evaluated.ok, blockedBy, requiredEvidenceFields: definition.evidenceFields, needsDelayReason: key === 'RESCHEDULE_APPOINTMENT' || (key === 'REASSIGN_REFERRAL' && row.dueAt !== null && row.dueAt < now) });
        }
        await record(tx, { actorType: ActorType.USER, actorId: actor.userId, action: 'AVAILABLE_TRANSITIONS_READ', entityType: 'ScreeningCase', entityId: row.id }, clock);
        return previews;
      });
      res.status(200).json(AvailableTransitionsResponseSchema.parse(rows));
    } catch (error) { next(error); }
  });

  router.get('/:id/evidence', requireRole('DOCTOR', 'COORDINATOR', 'ADMIN'), validateQuery(CursorQuerySchema), async (req, res, next) => {
    try {
      const query = CursorQuerySchema.parse(req.query);
      const cursor = query.cursor ? decodeReferralCursor(query.cursor) : undefined;
      const page = await withTransaction(prisma, async (tx) => {
        const actor = toCaseActor(req);
        const row = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseIdParam(req) }, caseVisibility(actor, clock.now())] }, select: { id: true, originProviderId: true } });
        if (!row) throw AppError.notFound('Case not found.');
        if (actor.role === 'DOCTOR' && actor.providerId !== row.originProviderId) throw AppError.notFound('Case not found.');
        const permittedKinds = actor.role === 'COORDINATOR' ? CoordinatorEvidenceKindSchema.options : undefined;
        const rows = await tx.evidence.findMany({ where: { caseId: row.id, ...(permittedKinds ? { kind: { in: [...permittedKinds] } } : {}), ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: query.limit + 1 });
        await record(tx, { actorType: ActorType.USER, actorId: actor.userId, action: 'CASE_EVIDENCE_READ', entityType: 'ScreeningCase', entityId: row.id }, clock);
        return rows;
      });
      const hasMore = page.length > query.limit;
      const rows = hasMore ? page.slice(0, query.limit) : page;
      const items = rows.map((row) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { caseId: _omitCaseId, ...rowForDto } = row;
        return (req.user!.role === 'COORDINATOR' ? CoordinatorEvidenceDtoSchema : EvidenceDtoSchema).parse({ ...rowForDto, createdAt: row.createdAt.toISOString() });
      });
      const last = rows[rows.length - 1];
      const output = { items, nextCursor: hasMore && last ? encodeReferralCursor(last.createdAt, last.id) : null, updatedAt: clock.now().toISOString() };
      res.status(200).json(req.user!.role === 'COORDINATOR' ? CoordinatorEvidenceCursorPageSchema.parse(output) : EvidenceCursorPageSchema.parse(output));
    } catch (error) { next(error); }
  });

  router.get(
    '/:id/events',
    validateQuery(CursorQuerySchema),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const page = await listCaseEvents(
          { prisma, clock },
          toCaseActor(req),
          caseIdParam(req),
          CursorQuerySchema.parse(req.query),
        );
        res.status(200).json(page);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/:id/referrals', validateQuery(CursorQuerySchema), async (req, res, next) => {
    try {
      const query = CursorQuerySchema.parse(req.query);
      const cursor = query.cursor ? decodeReferralCursor(query.cursor) : undefined;
      const page = await withTransaction(prisma, async (tx) => {
        const visibleCase = await tx.screeningCase.findFirst({ where: { AND: [{ id: caseIdParam(req) }, caseVisibility(toCaseActor(req), clock.now())] }, select: { id: true } });
        if (!visibleCase) throw AppError.notFound('Case not found.');
        const rows = await tx.referral.findMany({ where: { caseId: visibleCase.id, ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: query.limit + 1, include: { toProvider: true } });
        await record(tx, { actorType: ActorType.USER, actorId: req.user!.id, action: 'REFERRAL_LIST_READ', entityType: 'ScreeningCase', entityId: visibleCase.id }, clock);
        return rows;
      });
      const hasMore = page.length > query.limit;
      const rows = hasMore ? page.slice(0, query.limit) : page;
      const last = rows.at(-1);
      const pagination = { nextCursor: hasMore && last ? encodeReferralCursor(last.createdAt, last.id) : null, updatedAt: clock.now().toISOString() };
      if (req.user!.role === 'PATIENT') {
        res.status(200).json(makeCursorPageSchema(ReferralPatientSchema).parse({ ...pagination, items: rows.map(projectPatientReferral) }));
      } else {
        const items = rows.map(({ toProvider: _provider, ...row }) => ReferralDtoSchema.parse({
          ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), respondedAt: row.respondedAt?.toISOString() ?? null,
        }));
        res.status(200).json(makeCursorPageSchema(ReferralDtoSchema).parse({ ...pagination, items }));
      }
    } catch (error) { next(error); }
  });

  router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await getCase(
        { prisma, clock },
        toCaseActor(req),
        caseIdParam(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function previewEvidence(key: TransitionKey, fields: readonly string[], row: { id: string; originProviderId: string; explanations: Array<{ id: string; language: string; status: string; inputHash: string }>; reviewDraftResultCategoryCode: string | null; reviewDraftNextStepCode: string | null; reviewDraftUrgencyLabel: 'ROUTINE' | 'URGENT' | null; reviewRoute: string | null; reviewDraftDoctorNote: string | null }): Record<string, unknown> {
  const evidence: Record<string, unknown> = {};
  const values: Record<string, unknown> = { patientId: '11111111-1111-4111-8111-111111111111', originProviderId: row.originProviderId, pathway: 'Preview', screeningType: 'Preview', resultCategory: 'Preview', preliminarySummary: 'Preview', recommendedAction: 'Preview', intakeUrgency: 'ROUTINE', assignedDoctorId: '11111111-1111-4111-8111-111111111111', toProviderId: '11111111-1111-4111-8111-111111111111', referralId: '11111111-1111-4111-8111-111111111111', referralReason: 'Preview', scheduledAt: '2030-01-01T00:00:00.000Z', location: 'Preview', carePlan: 'Preview', followUpAt: '2030-01-02T00:00:00.000Z', documentedReason: 'Preview', externalProviderName: 'Preview', facilityContact: 'Preview', handoverSummary: 'Preview', careCompletionSummary: 'Preview', postTreatmentFindings: 'Preview', surveillancePlan: 'Preview' };
  for (const raw of fields) { const field = raw.split('=')[0].replace('?', ''); if (field === 'closureReason') values[field] = raw.split('=')[1]; else if (field !== 'delayReason') evidence[field] = values[field] ?? 'Preview'; }
  if (key === 'REVIEW_CASE') {
    const fields = ReviewDraftRequestSchema.safeParse({ resultCategoryCode: row.reviewDraftResultCategoryCode, nextStepCode: row.reviewDraftNextStepCode, urgencyLabel: row.reviewDraftUrgencyLabel, route: row.reviewRoute, ...(row.reviewDraftDoctorNote !== null ? { doctorNote: row.reviewDraftDoctorNote } : {}) });
    const draftHash = fields.success ? hashExplanationInput(fields.data) : null;
    evidence.approvedExplanationIds = row.explanations.filter((item) => item.status === 'APPROVED' && item.inputHash === draftHash).slice(0, 2).map((item) => item.id);
  }
  const parsed = TransitionEvidenceSchemas[key].safeParse(evidence);
  return parsed.success ? parsed.data as Record<string, unknown> : evidence;
}
function blockMessage(code: string, details?: Record<string, unknown>): string { const required = details?.required; if (code === 'EVIDENCE_MISSING' && typeof required === 'string') return `Required workflow fact is not recorded: ${required}.`; if (code === 'FORBIDDEN') return 'This role or provider cannot perform this transition.'; if (code === 'CONSENT_REQUIRED') return 'Active cross-provider consent is required.'; if (code === 'DELAY_REASON_REQUIRED') return 'A delay reason is required.'; if (code === 'INVALID_TRANSITION') return 'This transition is not available from the current state.'; return 'Complete the required transition evidence.'; }

function decodeReferralCursor(cursor: string): { createdAt: Date; id: string } {
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { createdAt: string; id: string };
    const createdAt = new Date(value.createdAt);
    if (!value.id || Number.isNaN(createdAt.getTime())) throw new Error('invalid');
    return { createdAt, id: value.id };
  } catch { throw AppError.validation('Invalid pagination cursor.'); }
}

function encodeReferralCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id })).toString('base64url');
}

function caseIdParam(req: Request): string {
  const value = req.params.id;
  return Array.isArray(value) ? value[0] ?? '' : value;
}

function toCaseActor(req: Request): CaseActor {
  if (!req.user) throw new Error('Authenticated case route has no user.');
  return {
    userId: req.user.id,
    role: req.user.role,
    providerId: req.user.providerId,
  };
}

function draftFields(row: { reviewDraftResultCategoryCode: string | null; reviewDraftNextStepCode: string | null; reviewDraftUrgencyLabel: 'ROUTINE' | 'URGENT' | null; reviewRoute: string | null; reviewDraftDoctorNote: string | null }) {
  const result = ReviewDraftRequestSchema.safeParse({
    resultCategoryCode: row.reviewDraftResultCategoryCode,
    nextStepCode: row.reviewDraftNextStepCode,
    urgencyLabel: row.reviewDraftUrgencyLabel,
    route: row.reviewRoute,
    ...(row.reviewDraftDoctorNote !== null ? { doctorNote: row.reviewDraftDoctorNote } : {}),
  });
  return result.success ? result.data : null;
}

function explanationResponse(item: { id: string; language: 'EN' | 'AR' | 'OTHER'; text: string; source: 'TEMPLATE' | 'LLM'; status: 'DRAFT' | 'APPROVED'; approvedBy: string | null; approvedAt: Date | null; updatedAt: Date; inputHash: string }, current: boolean, doctor: boolean) {
  let output: Record<string, unknown> = {};
  try { output = JSON.parse(item.text) as Record<string, unknown>; } catch { output = { text: item.text }; }
  const sections = typeof output.sections === 'object' && output.sections !== null ? output.sections as Record<string, unknown> : {};
  const doctorNote = typeof sections.doctorNote === 'string' ? sections.doctorNote : null;
  const safeSections = { ...sections };
  delete safeSections.doctorNote;
  delete output.inputHash;
  return {
    id: item.id,
    language: item.language,
    text: JSON.stringify({ ...output, sections: safeSections }),
    source: item.source,
    status: item.status,
    approvedBy: item.approvedBy,
    approvedAt: item.approvedAt?.toISOString() ?? null,
    updatedAt: item.updatedAt.toISOString(),
    inputHash: item.inputHash,
    current,
    reviewNotice: item.language === 'AR' ? 'UNREVIEWED_TRANSLATION' : 'NONE',
    doctorNoteSection: doctorNote && isSafePatientDoctorNote(doctorNote) ? { label: 'Not translated' as const, text: doctorNote } : null,
    ...(doctor ? { stale: !current } : {}),
  };
}
