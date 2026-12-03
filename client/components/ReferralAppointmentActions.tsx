'use client';

import { useState, type FormEvent } from 'react';
import { RejectReferralRequestSchema } from '@careloop/shared';
import { apiFetch } from '../lib/api';
import { buildAttendanceBody } from '../lib/workflow-actions';
import { DelayReasonSelect } from './ResolveEscalationForm';
import { workflowInputClass, type RunWorkflowAction } from './TransitionActionPanel';
import { Button } from './ui';

type ActionProps = { id: string; busy: boolean; runAction: RunWorkflowAction };

export function RejectReferralForm({ id, busy, runAction }: ActionProps) {
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const result = RejectReferralRequestSchema.safeParse({ rejectionReason: fields.get('rejectionReason') });
    if (!result.success) {
      setError('Enter a rejection reason.');
      return;
    }
    setError('');
    void runAction(() => apiFetch(`/api/v1/referrals/${encodeURIComponent(id)}/reject`, { method: 'POST', body: result.data }),
      'Referral rejected. The case returned to the sending coordinator queue and the reassignment deadline was reset.');
  }
  return (
    <form onSubmit={submit} className="mt-3 max-w-lg space-y-3 text-sm">
      <fieldset disabled={busy} className="space-y-3">
        <label className="block">Rejection reason
          <textarea className={workflowInputClass} name="rejectionReason" required maxLength={2000} rows={3} />
        </label>
        <Button type="submit" disabled={busy}>Reject referral</Button>
      </fieldset>
      <p role="status">{error}</p>
    </form>
  );
}

export function AttendanceForm({ id, busy, runAction }: ActionProps) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const result = buildAttendanceBody(status, String(fields.get('delayReason') ?? ''), String(fields.get('note') ?? ''));
    if (!result.success) {
      setError('Select an attendance outcome and a delay reason for a missed appointment.');
      return;
    }
    setError('');
    void runAction(() => apiFetch(`/api/v1/appointments/${encodeURIComponent(id)}/attendance`, { method: 'POST', body: result.data }),
      result.data.status === 'ATTENDED' ? 'Appointment marked attended. The due date was reset.' : 'Appointment marked missed. The due date was reset.');
  }
  return (
    <form onSubmit={submit} className="mt-3 max-w-lg space-y-3 text-sm">
      <fieldset disabled={busy} className="space-y-3">
        <label className="block">Attendance
          <select className={workflowInputClass} required value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Select attendance</option>
            <option value="ATTENDED">Attended</option>
            <option value="MISSED">Missed</option>
          </select>
        </label>
        {status === 'MISSED' && <>
          <DelayReasonSelect required />
          <label className="block">Note (optional)
            <textarea className={workflowInputClass} name="note" rows={3} maxLength={2000} />
          </label>
        </>}
        <Button type="submit" disabled={busy}>Record attendance</Button>
      </fieldset>
      <p role="status">{error}</p>
    </form>
  );
}
