import type { AvailableTransition } from '@careloop/shared';
import { Card, Spinner } from './ui';
import { reviewErrorMessage } from '../lib/doctor-review';

export type TransitionPreview =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; items: AvailableTransition[] };

export function TransitionBlockers({ transition }: { transition: AvailableTransition }) {
  return (
    <ul className="list-disc space-y-1 ps-5">
      {transition.blockedBy.map((blocker, index) => (
        <li key={`${blocker.code}-${index}`}>{blocker.message}</li>
      ))}
    </ul>
  );
}

export function DoctorTransitions({ preview }: { preview: TransitionPreview }) {
  return (
    <Card title="What can happen next" headingLevel={2}>
      {preview.status === 'loading' ? <Spinner label="Loading next steps…" />
        : preview.status === 'error' ? <p role="alert">{reviewErrorMessage(preview.error)}</p>
        : preview.items.length === 0 ? <p className="text-sm">No next steps are available for this case.</p>
        : (
          <ul className="space-y-3 text-sm">
            {preview.items.map((transition) => (
              <li key={transition.transitionKey}>
                <p className="font-semibold">{transition.label} · {transition.allowed ? 'Allowed' : 'Blocked'}</p>
                {transition.blockedBy.length > 0 && <TransitionBlockers transition={transition} />}
              </li>
            ))}
          </ul>
        )}
    </Card>
  );
}
