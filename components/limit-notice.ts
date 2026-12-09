import { toast } from 'sonner';

// A daily AI limit reached (the server answers 429 with `limit`, lib/assets.ts › limitResponse): said as a
// notice of its own, with when one frees up, never as a generic error.

export class LimitError extends Error {
  constructor(message: string) { super(message); this.name = 'LimitError'; }
}

export const isLimit = (res: Response, data: { limit?: unknown } | null | undefined) => res.status === 429 && !!data?.limit;

export function showLimit(detail: string) {
  toast.warning('Daily limit reached', { description: detail, duration: 12_000 });
}

/** A failure from Studio: the limit notice when it is one, the error otherwise. */
export function showFailure(e: unknown, fallback = 'Something went wrong. Try again.') {
  if (e instanceof LimitError) showLimit(e.message);
  else toast.error((e as Error)?.message || fallback);
}
