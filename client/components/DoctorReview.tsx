'use client';

import { useState, type FormEvent } from 'react';
import type { AvailableTransition, CaseDetailDoctor } from '@careloop/shared';
import { formatStaffDubaiDateTime } from '../lib/doctor-case';
import { ApiError, apiFetch } from '../lib/api';
import { buildReviewEvidence, doctorNoteMaxLength, getReviewSteps, reviewDraftOptions, reviewFieldErrors, validateReviewDraft } from '../lib/doctor-review';
import { reviewCodeLabels } from '../lib/i18n/en';
import { ExplanationView } from './ExplanationView';
import { TransitionBlockers } from './DoctorTransitions';
import { Button, Card, FormField } from './ui';

const fieldLabels = {
  resultCategoryCode: 'Result category',
  nextStepCode: 'Next step',
  urgencyLabel: 'Urgency',
  route: 'Route',
};
const selectFields = Object.keys(fieldLabels) as (keyof typeof fieldLabels)[];
const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-teal-600';

export function DoctorReview({ detail, onReload, transition, busy, needsReload, runAction }: {
  detail: CaseDetailDoctor;
  onReload: () => void;
  transition?: AvailableTransition;
  busy: boolean;
  needsReload: boolean;
  runAction: (request: () => Promise<unknown>, success: string) => Promise<void>;
}) {
  const [form, setForm] = useState(() => ({
    resultCategoryCode: detail.reviewDraft.resultCategoryCode ?? '',
    nextStepCode: detail.reviewDraft.nextStepCode ?? '',
    urgencyLabel: detail.reviewDraft.urgencyLabel ?? '',
    route: detail.reviewDraft.route ?? '',
    doctorNote: detail.reviewDraft.doctorNote ?? '',
  }));
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const endpoint = `/api/v1/cases/${encodeURIComponent(detail.id)}`;

  function submit(path: string, method: 'POST' | 'PUT', body: unknown, success: string) {
    void runAction(async () => {
      try {
        await apiFetch(`${endpoint}${path}`, { method, body });
      } catch (error) {
        if (path === '/review-draft' && error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
          setErrors(reviewFieldErrors(error.details));
        }
        throw error;
      }
    }, success);
  }

  const disabled = busy || needsReload;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const { doctorNote, ...fields } = form;
    const result = validateReviewDraft({ ...fields, ...(doctorNote.trim() && { doctorNote }) });
    if (!result.success) {
      setErrors(reviewFieldErrors(result.error.flatten()));
      return;
    }
    setErrors({});
    submit('/review-draft', 'PUT', result.data, 'Review draft saved.');
  }

  const evidence = buildReviewEvidence(detail.explanations);

  // The API orders explanations newest first. Prefer current rows to stale history.
  const previews = (['EN', 'AR'] as const).map((language) => ({
    language,
    label: language === 'EN' ? 'English' : 'Arabic',
    explanation: detail.explanations.find((item) => item.language === language && item.current)
      ?? detail.explanations.find((item) => item.language === language),
  }));

  return (
    <Card title="Review" headingLevel={2}>
      <div className="space-y-5">
        <ol aria-label="Review steps" className="grid gap-3 sm:grid-cols-4">
          {getReviewSteps(detail.reviewReadiness, detail.explanations).map((step) => (
            <li key={step.label} aria-current={step.status === 'current' ? 'step' : undefined} className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className="font-semibold">{step.label}</p>
              <p className="capitalize">{step.status}</p>
              {step.reason && <p className="text-xs text-slate-600">{step.reason}</p>}
            </li>
          ))}
        </ol>
        <form className="space-y-4" onSubmit={save} noValidate>
          <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
            {selectFields.map((field) => (
              <FormField key={field} id={field} label={fieldLabels[field]} error={errors[field]} required>
                <select className={inputClass} required value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })}>
                  <option value="">Select an option</option>
                  {reviewDraftOptions[field].map((code) => <option key={code} value={code}>{reviewCodeLabels[code]}</option>)}
                </select>
              </FormField>
            ))}
            <FormField id="doctorNote" label="Doctor note (optional)" error={errors.doctorNote} helpText="Shown to the patient exactly as written, not translated; do not include numbers or clinical details.">
              <textarea className={inputClass} rows={3} maxLength={doctorNoteMaxLength} value={form.doctorNote} onChange={(event) => setForm({ ...form, doctorNote: event.target.value })} />
            </FormField>
          </fieldset>
          <Button type="submit" disabled={disabled}>Save draft</Button>
        </form>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || !detail.reviewReadiness.draftComplete}
          onClick={() => submit('/explanations/generate', 'POST', {}, 'Explanations generated.')}
        >
          Generate explanations
        </Button>
        {detail.explanations.some((item) => item.status === 'APPROVED' && !item.current &&
          !detail.explanations.some((candidate) => candidate.language === item.language && candidate.current && candidate.status === 'APPROVED')) && (
          <p className="text-sm font-medium text-amber-900">The draft changed and earlier approvals became stale. Regenerate the explanations and approve them again.</p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {previews.map(({ language, label, explanation }) => {
            const approval = detail.events.find((event) => explanation &&
              event.type === 'EXPLANATION_APPROVED' && event.payload?.explanationId === explanation.id);
            return (
              <section key={language} className="space-y-3 rounded-lg border border-slate-200 p-4">
                <h3 className="font-semibold">{label} explanation</h3>
                {explanation ? (
                  <>
                    <p className="text-sm font-medium">
                      {!explanation.current ? 'Stale' : explanation.status === 'DRAFT' ? 'Draft' : 'Approved'}
                    </p>
                    <ExplanationView key={explanation.id} explanation={explanation} />
                    {approval && (
                      <p className="text-sm">
                        Approved by <bdi>{approval.actorName ?? approval.actorId ?? 'Unknown approver'}</bdi> on{' '}
                        <time dateTime={approval.createdAt}>{formatStaffDubaiDateTime(approval.createdAt)} (Asia/Dubai)</time>
                      </p>
                    )}
                  </>
                ) : <p className="text-sm text-slate-600">No explanation generated yet.</p>}
                <Button
                  type="button"
                  variant="secondary"
                  disabled={disabled || !explanation?.current || explanation.status !== 'DRAFT'}
                  onClick={() => {
                    if (explanation) submit(`/explanations/${encodeURIComponent(explanation.id)}/approve`, 'POST', {}, `${label} explanation approved.`);
                  }}
                >
                  Approve {label}
                </Button>
              </section>
            );
          })}
        </div>
        <div className="space-y-2">
          <Button
            type="button"
            disabled={disabled || !transition?.allowed || !evidence}
            aria-describedby={!transition?.allowed || !evidence ? 'mark-reviewed-blockers' : undefined}
            onClick={() => {
              if (transition?.allowed && evidence) {
                submit('/transitions', 'POST', { transitionKey: 'REVIEW_CASE', expectedState: 'NEW', evidence }, 'Case marked reviewed.');
              }
            }}
          >
            Mark reviewed
          </Button>
          {(!transition?.allowed || !evidence) && (
            <div id="mark-reviewed-blockers" className="text-sm text-slate-700">
              {transition?.blockedBy.length ? <TransitionBlockers transition={transition} /> : (
                <p>{transition?.allowed ? 'Reload the case to get the current approval records.' : 'Review availability could not be confirmed.'}</p>
              )}
            </div>
          )}
          <Button type="button" variant="outline" disabled={busy} onClick={onReload}>Reload case</Button>
        </div>
      </div>
    </Card>
  );
}
