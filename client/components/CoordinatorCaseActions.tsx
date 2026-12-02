'use client';

import { useState, type FormEvent } from 'react';
import {
  AssignOwnerRequestSchema, ContactChannelSchema, ContactOutcomeSchema, DelayReasonSchema,
  ResolveEscalationRequestSchema, type AttentionResponse, type CaseDetailCoordinator,
  type ContactAttemptDto, type ProviderStaffDto,
} from '@careloop/shared';
import { apiFetch } from '../lib/api';
import { buildContactAttemptBody, coordinatorMayResolve, requiresResolutionDelayReason } from '../lib/coordinator';
import { formatEnumLabel, formatStaffDubaiDateTime } from '../lib/doctor-case';
import { reviewErrorMessage } from '../lib/doctor-review';
import { Button, Card } from './ui';

const inputClass = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

function DelayReasonSelect({ required = false }: { required?: boolean }) {
  return (
    <label className="block">
      Delay reason {required ? '(required)' : '(optional)'}
      <select className={inputClass} name="delayReason" required={required}>
        <option value="">Select a reason</option>
        {DelayReasonSchema.options.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}
      </select>
    </label>
  );
}

type Action = 'contact' | 'owner' | 'resolve';

export function CoordinatorCaseActions({ data, attention, attempts, staff, reload }: {
  data: CaseDetailCoordinator;
  attention: AttentionResponse | null;
  attempts: ContactAttemptDto[] | null;
  staff: ProviderStaffDto[] | null;
  reload: () => Promise<void>;
}) {
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const path = `/api/v1/cases/${encodeURIComponent(data.id)}`;
  const closed = data.state === 'CLOSED';
  const needsDelayReason = attention ? requiresResolutionDelayReason(attention.overdueBy) : false;

  async function run(form: HTMLFormElement, action: Action, request: () => Promise<unknown>, success: string) {
    if (pending) return;
    setPending(action);
    setMessage('');
    try {
      await request();
      form.reset();
      setMessage(success);
      try {
        await reload();
      } catch {
        setMessage(`${success} Refresh this page to see the latest case details.`);
      }
    } catch (error) {
      setMessage(reviewErrorMessage(error));
    } finally {
      setPending(null);
    }
  }

  async function logAttempt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const result = buildContactAttemptBody({
      channel: String(fields.get('channel')),
      outcome: String(fields.get('outcome')),
      notes: String(fields.get('notes') ?? ''),
      delayReason: String(fields.get('delayReason') ?? ''),
    });
    if (!result.success) {
      setMessage('Check the channel, outcome, notes and delay reason.');
      return;
    }
    await run(form, 'contact', () => apiFetch(`${path}/contact-attempts`, { method: 'POST', body: result.data }),
      result.data.outcome === 'REACHED' ? 'Contact attempt recorded.'
        : 'Contact attempt recorded. A reminder was sent to the patient. A third failed attempt for this step escalates the case.');
  }

  async function assignOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = AssignOwnerRequestSchema.safeParse({ userId: new FormData(form).get('userId') });
    if (!result.success || !staff?.some((person) => person.id === result.data.userId)) {
      setMessage('Select an eligible staff member.');
      return;
    }
    await run(form, 'owner', () => apiFetch(`${path}/owner`, { method: 'PUT', body: result.data }), 'Owner assigned.');
  }

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const delayReason = fields.get('delayReason') || undefined;
    if (needsDelayReason && !delayReason) {
      setMessage('Select a delay reason for this overdue case.');
      return;
    }
    const result = ResolveEscalationRequestSchema.safeParse({ actionPlan: fields.get('actionPlan'), delayReason });
    if (!result.success) {
      setMessage('Enter an action plan of 10 to 500 characters and check the delay reason.');
      return;
    }
    await run(form, 'resolve', () => apiFetch(`${path}/escalation/resolve`, { method: 'POST', body: result.data }),
      'Escalation resolved. The due date was reset.');
  }

  return (
    <div className="space-y-5">
      <p aria-live="polite" aria-atomic="true" className="text-sm font-medium text-slate-800">{message}</p>
      {data.escalationLevel !== 'LEVEL_0' && (
        <Card title="Escalation" headingLevel={2}>
          <p className="font-semibold">{formatEnumLabel(data.escalationLevel)}</p>
          {data.escalatedAt && <p>Since <time dateTime={data.escalatedAt}>{formatStaffDubaiDateTime(data.escalatedAt)} (Asia/Dubai)</time></p>}
          {attention?.reasons.length ? <ul className="mt-2 list-disc ps-5">
            {attention.reasons.map((reason) => <li key={reason.code}>{reason.text}</li>)}
          </ul> : <p className="mt-2">No active attention reasons are available.</p>}
          {!coordinatorMayResolve(data.escalationLevel) ? <p className="mt-3 font-medium">A doctor must resolve this level</p>
            : !closed && (attention ? (
              <form onSubmit={(event) => void resolve(event)} className="mt-4 max-w-lg space-y-3 text-sm">
                <label className="block">Action plan
                  <textarea className={inputClass} name="actionPlan" rows={3} required minLength={10} maxLength={500} />
                </label>
                <DelayReasonSelect required={needsDelayReason} />
                <Button type="submit" loading={pending === 'resolve'} disabled={pending !== null}>Resolve escalation</Button>
              </form>
            ) : <p className="mt-3">Refresh the attention details before resolving this escalation.</p>)}
        </Card>
      )}
      {!closed && (
        <Card title="Assign owner" headingLevel={2}>
          {staff?.length ? (
            <form onSubmit={(event) => void assignOwner(event)} className="max-w-lg space-y-3 text-sm">
              <label className="block">Eligible staff
                <select className={inputClass} name="userId" required defaultValue="">
                  <option value="">Select a staff member</option>
                  {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
              </label>
              <Button type="submit" loading={pending === 'owner'} disabled={pending !== null}>Assign owner</Button>
            </form>
          ) : <p>{staff ? 'No eligible staff are available.' : 'Eligible staff could not load.'}</p>}
        </Card>
      )}
      <Card title="Contact attempts" headingLevel={2}>
        {attempts?.length ? (
          <ul className="space-y-2 text-sm">
            {attempts.map((item) => (
              <li key={item.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-medium">{formatEnumLabel(item.channel)} · {formatEnumLabel(item.outcome)}</p>
                <time dateTime={item.createdAt}>{formatStaffDubaiDateTime(item.createdAt)} (Asia/Dubai)</time>
                {item.delayReason && <p>{formatEnumLabel(item.delayReason)}</p>}
                {item.notes && <p dir="auto" className="whitespace-pre-line">{item.notes}</p>}
              </li>
            ))}
          </ul>
        ) : <p>{attempts ? 'No contact attempts recorded.' : 'Contact attempts could not load.'}</p>}
        {!closed && (
          <form onSubmit={(event) => void logAttempt(event)} className="mt-4 max-w-lg space-y-3 text-sm">
            <label className="block">Channel
              <select className={inputClass} name="channel" required defaultValue="">
                <option value="">Select a channel</option>
                {ContactChannelSchema.options.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}
              </select>
            </label>
            <label className="block">Outcome
              <select className={inputClass} name="outcome" required defaultValue="">
                <option value="">Select an outcome</option>
                {ContactOutcomeSchema.options.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}
              </select>
            </label>
            <label className="block">Notes (optional)
              <textarea className={inputClass} name="notes" rows={3} maxLength={2000} />
            </label>
            <DelayReasonSelect />
            <Button type="submit" loading={pending === 'contact'} disabled={pending !== null}>Log contact attempt</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
