'use client';

import { useRef, useState, type FormEvent } from 'react';
import { DemoClockDtoSchema, type AdvanceDemoClockRequest, type DemoClockDto } from '@careloop/shared';
import { z } from 'zod';
import { clockResultMessage, clockUnits, validateClockAdvance } from '../lib/admin-clock';
import { ApiError, apiFetch } from '../lib/api';
import { formatEnumLabel, formatStaffDubaiDateTime } from '../lib/doctor-case';
import { reviewErrorMessage } from '../lib/doctor-review';
import { Button, Card, ErrorBanner } from './ui';

const clockPath = '/api/v1/demo/clock';
const resetSchema = DemoClockDtoSchema.pick({ now: true });
const advanceSchema = resetSchema.extend({ escalationsRaised: z.number().int().nonnegative() });

export function loadAdminClock(signal?: AbortSignal) {
  return apiFetch(clockPath, { schema: DemoClockDtoSchema, cache: 'no-store', signal });
}

export function AdminClockPanel({ clock, readError, refresh }: {
  clock: DemoClockDto | null;
  readError: unknown;
  refresh: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>(null);
  const failure = error ?? readError;
  const disabled = failure instanceof ApiError && failure.status === 404;

  async function changeClock(body?: AdvanceDemoClockRequest) {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      if (body) {
        const result = await apiFetch(`${clockPath}/advance`, { method: 'POST', body, schema: advanceSchema });
        setMessage(clockResultMessage(result.now, result.escalationsRaised));
      } else {
        const result = await apiFetch(`${clockPath}/reset`, { method: 'POST', schema: resetSchema });
        setMessage(clockResultMessage(result.now));
      }
    } catch (failure) {
      setError(failure);
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  function advanceCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const body = validateClockAdvance(String(fields.get('amount')), String(fields.get('unit')));
    if (body) void changeClock(body);
    else setMessage('Enter a positive whole number up to 30 days. If a large amount cannot be sent in one request, try a smaller amount.');
  }

  return <Card title="Demo clock" headingLevel={2}>
    <div className="space-y-3">
      <p>Demo controls change simulated time for everyone</p>
      {clock && <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt>Now</dt><dd><time dateTime={clock.now}>{formatStaffDubaiDateTime(clock.now)} (Asia/Dubai)</time></dd></div>
        <div><dt>Simulated</dt><dd>{clock.isSimulated ? 'Yes' : 'No'}</dd></div>
        <div><dt>Offset</dt><dd>{clock.offsetMs / 60000} minutes</dd></div>
      </dl>}
      {disabled ? <p>Demo controls are disabled in this environment.</p> : Boolean(failure) && <ErrorBanner message={reviewErrorMessage(failure)} />}
      {!disabled && <>
        <div className="flex flex-wrap gap-2">
          {[1, 24, 25, 48].map((amount) => <Button key={amount} type="button" variant="outline" disabled={busy || !clock}
            onClick={() => void changeClock({ amount, unit: 'HOURS' })}>+{amount} {amount === 1 ? 'hour' : 'hours'}</Button>)}
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={advanceCustom} noValidate>
          <label className="grid gap-1 text-sm">Custom amount
            <input className="rounded-md border border-slate-300 px-3 py-2" name="amount" type="text" inputMode="numeric" disabled={busy || !clock} />
          </label>
          <label className="grid gap-1 text-sm">Unit
            <select className="rounded-md border border-slate-300 bg-white px-3 py-2" name="unit" defaultValue="HOURS" disabled={busy || !clock}>
              {clockUnits.map((unit) => <option key={unit} value={unit}>{formatEnumLabel(unit)}</option>)}
            </select>
          </label>
          <Button type="submit" disabled={busy || !clock}>Advance clock</Button>
          <Button type="button" variant="outline" disabled={busy || !clock} onClick={() => dialog.current?.showModal()}>Reset clock</Button>
        </form>
      </>}
      <p role="status" aria-live="polite" aria-atomic="true">{message}</p>
      <dialog ref={dialog} aria-labelledby="reset-clock-title" className="m-auto w-full max-w-md rounded-xl p-5 backdrop:bg-black/50">
        <h3 id="reset-clock-title" className="text-lg font-semibold">Reset demo clock?</h3>
        <p className="my-3">This clears the simulated time offset for everyone.</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>Cancel</Button>
          <Button type="button" variant="danger" onClick={() => { dialog.current?.close(); void changeClock(); }}>Reset clock</Button>
        </div>
      </dialog>
    </div>
  </Card>;
}
