import { z } from "zod";

// Browser-side schemas must also work under the production script policy.
z.config({ jitless: true });
export { z };
