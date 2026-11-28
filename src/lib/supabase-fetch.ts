export const supabaseFetch: typeof fetch = (input, options) => {
  const deadline = AbortSignal.timeout(10_000);
  const existing = options?.signal ?? (input instanceof Request ? input.signal : null);
  return fetch(input, { ...options, signal: existing ? AbortSignal.any([existing, deadline]) : deadline });
};
