'use client';

import { useRef, useState } from 'react';
import { ApiError } from './api';
import { reviewErrorMessage } from './doctor-review';

export function useWorkflowAction(reload: () => Promise<string | undefined>) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function refresh(message: string, includeSummary: boolean) {
    try {
      const summary = await reload();
      setStale(false);
      setFeedback(includeSummary && summary ? `${message} ${summary}` : message);
    } catch {
      setStale(true);
      setFeedback(`${message} The latest case details could not load.`);
    }
  }

  async function runAction(request: () => Promise<unknown>, success: string) {
    if (locked.current || stale) return false;
    locked.current = true;
    setPending(true);
    setFeedback('');
    try {
      if (await request() === false) return false;
      await refresh(success, true);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'CONFLICT') {
        await refresh('The case changed. Review the latest details before trying again.', false);
      } else {
        setFeedback(reviewErrorMessage(error));
      }
      return false;
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  async function retry() {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    try {
      await refresh('Case reload requested.', true);
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return { busy: pending || stale, pending, stale, feedback, runAction, retry };
}
