'use client';

import { useState, type FormEvent } from 'react';
import { DelayReasonSchema, ResolveEscalationRequestSchema } from '@careloop/shared';
import { apiFetch } from '../lib/api';
import { formatEnumLabel } from '../lib/doctor-case';
import { workflowCasePath, workflowInputClass, type RunWorkflowAction } from './TransitionActionPanel';
import { Button } from './ui';

export function DelayReasonSelect({ required = false }: { required?: boolean }) {
  return (
    <label className="block">
      Delay reason {required ? '(required)' : '(optional)'}
      <select className={workflowInputClass} name="delayReason" required={required}>
        <option value="">Select a reason</option>
        {DelayReasonSchema.options.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}
      </select>
    </label>
  );
}

export function ResolveEscalationForm({ caseId, needsDelayReason, busy, runAction }: {
  caseId: string; needsDelayReason: boolean; busy: boolean; runAction: RunWorkflowAction;
}) {
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const delayReason = fields.get('delayReason') || undefined;
    if (needsDelayReason && !delayReason) {
      setError('Select a delay reason for this overdue case.');
      return;
    }
    const result = ResolveEscalationRequestSchema.safeParse({ actionPlan: fields.get('actionPlan'), delayReason });
    if (!result.success) {
      setError('Enter an action plan of 10 to 500 characters and check the delay reason.');
      return;
    }
    setError('');
    void runAction(() => apiFetch(`${workflowCasePath(caseId)}/escalation/resolve`, { method: 'POST', body: result.data }),
      'Escalation resolved. The due date was reset.').then((saved) => { if (saved) form.reset(); });
  }

  return (
    <form onSubmit={submit} className="mt-4 max-w-lg space-y-3 text-sm">
      <fieldset disabled={busy} className="space-y-3">
        <label className="block">Action plan
          <textarea className={workflowInputClass} name="actionPlan" rows={3} required minLength={10} maxLength={500} />
        </label>
        <DelayReasonSelect required={needsDelayReason} />
        <Button type="submit" disabled={busy}>Resolve escalation</Button>
      </fieldset>
      <p role="status">{error}</p>
    </form>
  );
}
