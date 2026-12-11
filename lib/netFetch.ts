// A time limit for every request to the backend.
//
// On a weak or unstable connection a request can stall without ever failing: the phone thinks it is still
// connected, nothing comes back, and React Native's networking on Android has no time limit of its own. Without
// this, a move could sit "sending" for minutes (no retry starts until the request fails) and loading screens could
// spin forever. With it, a stalled request fails after REQUEST_TIMEOUT_MS and the normal "offline / retry" handling
// takes over (queued moves are re-sent with back-off, screens show their error or try again).
//
// Realtime (websockets) does not go through fetch, so live updates are not affected.

export const REQUEST_TIMEOUT_MS = 15000;

/** Thrown when a request is aborted because it took too long (not because the caller cancelled it). */
export class RequestTimeoutError extends Error {
  readonly timedOut = true;
  constructor(ms: number) {
    super(`Request timed out after ${Math.round(ms / 1000)} s`);
    this.name = 'TimeoutError';
  }
}

/** True for a RequestTimeoutError (also when it is wrapped as the `context` / `cause` of another error). */
export function isRequestTimeout(err: unknown): boolean {
  let e = err as { timedOut?: boolean; context?: unknown; cause?: unknown } | null | undefined;
  for (let depth = 0; e && depth < 3; depth++) {
    if (e.timedOut === true) return true;
    e = (e.context ?? e.cause) as typeof e;
  }
  return false;
}

/**
 * Returns a fetch that gives up if no response has started arriving after `timeoutMs`. A signal passed by the caller
 * still works (its abort is passed on, and reported as the caller's own abort, not as a timeout).
 */
export function createFetchWithTimeout(
  timeoutMs: number = REQUEST_TIMEOUT_MS,
  baseFetch: typeof fetch = (input, init) => fetch(input, init)
): typeof fetch {
  return (input, init) => {
    const controller = new AbortController();
    const outer = init?.signal ?? null;
    let timedOut = false;
    const onOuterAbort = () => controller.abort();
    if (outer) {
      if (outer.aborted) controller.abort();
      else outer.addEventListener('abort', onOuterAbort);
    }
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    return baseFetch(input, { ...init, signal: controller.signal })
      .catch((err: unknown) => {
        if (timedOut) throw new RequestTimeoutError(timeoutMs);
        throw err;
      })
      .finally(() => {
        clearTimeout(timer);
        outer?.removeEventListener('abort', onOuterAbort);
      });
  };
}
