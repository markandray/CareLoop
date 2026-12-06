'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AvailableTransitionsResponseSchema, ProviderCursorPageSchema, NotificationDtoSchema, ConsentRequestNotificationRequestSchema, type AvailableTransition, type CaseState } from '@careloop/shared';
import { apiFetch } from '../lib/api';
import { coordinatorNow, loadCursorItems, loadDemoClock } from '../lib/coordinator';
import { formatEnumLabel } from '../lib/doctor-case';
import { mayRequestTransitionConsent, maySubmitTransition } from '../lib/workflow-actions';
import { reviewErrorMessage } from '../lib/doctor-review';
import { buildTransitionRequest, delayReasonField, isConfiguredTransition, transitionForms } from '../lib/transition-forms';
import { TransitionBlockers, type TransitionPreview } from './DoctorTransitions';
import { Button, Card, Spinner } from './ui';

export type StaffRole = 'DOCTOR' | 'COORDINATOR';
export type RunWorkflowAction = (request: () => Promise<unknown>, success: string) => Promise<boolean>;

export const workflowCasePath = (id: string) => `/api/v1/cases/${encodeURIComponent(id)}`;

export async function loadTransitionPreview(id: string, signal?: AbortSignal): Promise<TransitionPreview> {
  try {
    const items = await apiFetch(`${workflowCasePath(id)}/available-transitions`, {
      schema: AvailableTransitionsResponseSchema, cache: 'no-store', signal,
    });
    return { status: 'ready', items };
  } catch (error) {
    return { status: 'error', error };
  }
}

export const workflowInputClass = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

type PanelProps = {
  caseId: string;
  caseState: CaseState;
  role: StaffRole;
  referralId?: string;
  preview?: TransitionPreview;
  excludedProviderId?: string;
  isOriginProvider?: boolean;
  busy: boolean;
  runAction: RunWorkflowAction;
};

function TransitionForm({ entry, ...props }: PanelProps & { entry: AvailableTransition }) {
  const [error, setError] = useState('');
  const [consentProvider, setConsentProvider] = useState<{ id: string; name: string }>();
  const [sentConsentIds, setSentConsentIds] = useState<string[]>([]);
  const consentSent = consentProvider && sentConsentIds.includes(consentProvider.id);
  const [providers, setProviders] = useState<{ id: string; name: string }[] | null>(null);
  const [providerError, setProviderError] = useState(false);
  const key = entry.transitionKey;
  const hasProvider = isConfiguredTransition(key) && transitionForms[key].fields.some((field) => field.source === 'providers');
  useEffect(() => {
    if (!hasProvider) return;
    const controller = new AbortController();
    void loadCursorItems((query) => apiFetch(`/api/v1/providers?${query}`, {
      schema: ProviderCursorPageSchema, signal: controller.signal, cache: 'no-store',
    })).then((items) => {
      if (!controller.signal.aborted) setProviders(items);
    }).catch(() => {
      if (!controller.signal.aborted) setProviderError(true);
    });
    return () => controller.abort();
  }, [hasProvider]);
  if (!isConfiguredTransition(key)) return null;
  const transitionKey: keyof typeof transitionForms = key;
  const config = transitionForms[transitionKey];
  const fields = entry.needsDelayReason && key === 'REASSIGN_REFERRAL'
    ? [...config.fields, delayReasonField] : config.fields;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, String(value)]));
    if (props.referralId) values.referralId = props.referralId;
    setError('');
    setConsentProvider(undefined);
    void props.runAction(async () => {
      const clock = fields.some((field) => field.type === 'datetime') ? await loadDemoClock() : null;
      const result = buildTransitionRequest(transitionKey, values, props.caseState, {
        now: coordinatorNow(clock, new Date(performance.timeOrigin + performance.now()).toISOString()), needsDelayReason: entry.needsDelayReason,
      });
      if (!result.success) {
        setError(result.message);
        return false;
      }
      try {
        return await apiFetch(`${workflowCasePath(props.caseId)}/transitions`, { method: 'POST', body: result.data });
      } catch (error) {
        const provider = providers?.find(({ id }) => id === values.toProviderId);
        if (!provider || !mayRequestTransitionConsent(error, provider.id, props.isOriginProvider === true)) throw error;
        setError(reviewErrorMessage(error, { consentProviderName: provider.name }));
        setConsentProvider(provider);
        return false;
      }
    }, `${entry.label} saved.`).then((saved) => { if (saved) form.reset(); });
  }

  function requestConsent() {
    if (!consentProvider || consentSent) return;
    const providerId = consentProvider.id;
    void props.runAction(async () => {
      await apiFetch(`${workflowCasePath(props.caseId)}/consent-requests`, {
        method: 'POST',
        body: ConsentRequestNotificationRequestSchema.parse({ providerId }),
        schema: NotificationDtoSchema,
      });
      setSentConsentIds((ids) => [...ids, providerId]);
    }, 'Consent request sent.');
  }

  return (
    <form onSubmit={submit} className="mt-3 max-w-lg space-y-3">
      <fieldset disabled={props.busy} className="space-y-3">
        {fields.map((field) => (
          <label key={field.name} className="block">
            {field.label}{!field.required && ' (optional)'}
            {field.type === 'textarea' ? (
              <textarea className={workflowInputClass} name={field.name} required={field.required} maxLength={field.maxLength} rows={3} />
            ) : field.source === 'providers' ? (
              <select className={workflowInputClass} name={field.name} required={field.required} defaultValue="" disabled={!providers}
                onChange={() => { setError(''); setConsentProvider(undefined); }}>
                <option value="">{providerError ? 'Providers could not load' : providers ? 'Select a provider' : 'Loading providers…'}</option>
                {providers?.filter((provider) => provider.id !== props.excludedProviderId || key !== 'REASSIGN_REFERRAL')
                  .map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
              </select>
            ) : field.options ? (
              <select className={workflowInputClass} name={field.name} required={field.required} defaultValue="">
                <option value="">Select an option</option>
                {field.options.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}
              </select>
            ) : (
              <input className={workflowInputClass} name={field.name} type={field.type === 'datetime' ? 'datetime-local' : field.type}
                required={field.required} maxLength={field.maxLength} />
            )}
            {field.hint && <span className="text-xs text-slate-600">{field.hint}</span>}
          </label>
        ))}
        <Button type="submit" disabled={props.busy || (hasProvider && !providers) || (key === 'ACCEPT_REFERRAL' && !props.referralId)}>{entry.label}</Button>
      </fieldset>
      <p role="status">{consentSent ? `Consent request sent for ${consentProvider.name}.` : error}</p>
      {consentProvider && <Button type="button" onClick={requestConsent} disabled={props.busy || consentSent}>
        {consentSent ? 'Request sent' : 'Request consent'}
      </Button>}
    </form>
  );
}

export function TransitionActionPanel(props: PanelProps) {
  const { caseId, caseState, preview } = props;
  const [loaded, setLoaded] = useState<TransitionPreview>({ status: 'loading' });
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    void loadTransitionPreview(caseId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLoaded(result);
    });
    return () => controller.abort();
  }, [caseId, caseState, preview]);
  const transitions = preview ?? loaded;

  return (
    <Card title="Workflow actions" headingLevel={2}>
      {transitions.status === 'loading' ? <Spinner label="Loading workflow actions…" />
        : transitions.status === 'error' ? <p role="alert">{reviewErrorMessage(transitions.error)}</p>
        : !transitions.items.length ? <p>No next steps are available for this case.</p>
        : <ul className="space-y-3 text-sm">
          {transitions.items.map((entry) => {
            return <li key={entry.transitionKey} className="rounded-lg border border-slate-200 p-3">
              <h3 className="font-semibold">{entry.label} · {entry.allowed ? 'Allowed' : 'Blocked'}</h3>
              {entry.blockedBy.length > 0 && <TransitionBlockers transition={entry} />}
              {!isConfiguredTransition(entry.transitionKey) ? <p>Not available in this screen yet</p>
                : maySubmitTransition(entry, caseState, props.role)
                  && <TransitionForm {...props} entry={entry} />}
            </li>;
          })}
        </ul>}
    </Card>
  );
}
