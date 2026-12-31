import "server-only";
import { createHash } from "node:crypto";

const publicRange = "https://api.pwnedpasswords.com/range/";
const entry = /^[0-9A-F]{35}:\d{1,12}$/;

export async function leakedPasswordError(password: string): Promise<string | undefined> {
  // SHA-1 is the lookup format required by the range API. The complete hash stays here.
  const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  const fixture = process.env.SAINTS_AUTH_TEST === "1" && process.env.SITE_ENVIRONMENT === "local"
    && process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:3182";
  const url = (fixture ? "http://127.0.0.1:3182/test/password-range/" : publicRange) + prefix;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
        headers: { "Add-Padding": "true", "User-Agent": "Saints password protection" },
      });
      if (!response.ok) throw new Error("Password screening unavailable");
      const body = await response.text();
      const lines = body.trim().split(/\r?\n/);
      if (body.length > 120_000 || lines.some(line => !entry.test(line))) throw new Error("Invalid screening response");
      if (lines.some(line => line.startsWith(suffix + ":") && Number(line.slice(36)) > 0)) {
        return "Essa senha apareceu em vazamentos de dados. Escolha outra senha.";
      }
      return;
    } catch {
      // A temporary failure of the external range API must not block account access.
    }
  }
}
