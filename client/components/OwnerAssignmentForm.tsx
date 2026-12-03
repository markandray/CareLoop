'use client';

import { useState, type FormEvent } from 'react';
import { AssignOwnerRequestSchema, type ProviderStaffDto } from '@careloop/shared';
import { apiFetch } from '../lib/api';
import type { RunWorkflowAction } from './TransitionActionPanel';
import { Button, Card } from './ui';

const inputClass = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

export function OwnerAssignmentForm({ caseId, staff, busy, runAction }: {
  caseId: string;
  staff: ProviderStaffDto[] | null;
  busy: boolean;
  runAction: RunWorkflowAction;
}) {
  const [message, setMessage] = useState('');
  const path = `/api/v1/cases/${encodeURIComponent(caseId)}`;

  async function assignOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = AssignOwnerRequestSchema.safeParse({ userId: new FormData(form).get('userId') });
    if (!result.success || !staff?.some((person) => person.id === result.data.userId)) {
      setMessage('Select an eligible staff member.');
      return;
    }
    setMessage('');
    if (await runAction(() => apiFetch(`${path}/owner`, { method: 'PUT', body: result.data }), 'Owner assigned.')) form.reset();
  }

  return (
    <Card title="Assign owner" headingLevel={2}>
      <p aria-live="polite">{message}</p>
      {staff?.length ? (
        <form onSubmit={(event) => void assignOwner(event)} className="max-w-lg space-y-3 text-sm">
          <label className="block">Eligible staff
            <select className={inputClass} name="userId" required defaultValue="">
              <option value="">Select a staff member</option>
              {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <Button type="submit" disabled={busy}>Assign owner</Button>
        </form>
      ) : <p>{staff ? 'No eligible staff are available.' : 'Eligible staff could not load.'}</p>}
    </Card>
  );
}
