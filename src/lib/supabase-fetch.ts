export const supabaseFetch: typeof fetch = async (input, options) => {
  const existing = options?.signal ?? (input instanceof Request ? input.signal : null);
  const method = (options?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const attempts = method === "GET" || method === "HEAD" ? 2 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const deadline = AbortSignal.timeout(10_000);
    try {
      const response = await fetch(input, { ...options, cache: "no-store", signal: existing ? AbortSignal.any([existing, deadline]) : deadline });
      if (response.status >= 500 && attempt + 1 < attempts) continue;
      return response;
    } catch (error) {
      if (attempt + 1 >= attempts || (existing?.aborted ?? false)) throw error;
    }
  }
  throw new Error("A conexão com o serviço de autenticação falhou.");
};
