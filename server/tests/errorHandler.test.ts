import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError, errorHandler } from '../src/middleware/error/errorHandler';

function createResponse() {
  const captured: { statusCode: number; body: unknown } = { statusCode: 0, body: undefined };
  const res = {
    status(code: number) {
      captured.statusCode = code;
      return res;
    },
    json(body: unknown) {
      captured.body = body;
      return res;
    },
  };
  return { res, captured };
}

function invoke(error: unknown, res: unknown) {
  // The handler only uses res; req and next are placeholders for this unit test.
  errorHandler(error as never, {} as never, res as never, (() => {}) as never);
}

describe('errorHandler AppError branch', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns a fixed message for 5xx AppErrors and still logs the real error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { res, captured } = createResponse();

    invoke(new AppError(500, 'INTERNAL_ERROR', 'database password leaked'), res);

    expect(captured.statusCode).toBe(500);
    expect(captured.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error.' },
    });
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls[0]?.map(String).join(' ')).toContain('database password leaked');
  });

  it('keeps the real message for 4xx AppErrors', () => {
    const { res, captured } = createResponse();

    invoke(AppError.notFound('Case not found.'), res);

    expect(captured.statusCode).toBe(404);
    expect(captured.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Case not found.' },
    });
  });
});