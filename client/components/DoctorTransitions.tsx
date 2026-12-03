import type { AvailableTransition } from '@careloop/shared';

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
