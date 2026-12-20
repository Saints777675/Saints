import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const port = process.argv[2] ?? "3242";
if (process.argv.length > 3 || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  console.error("Uso: pnpm preview:local [porta entre 1 e 65535]");
  process.exit(1);
}

const hostname = "127.0.0.1";
const normalizedPort = String(Number(port));
const require = createRequire(import.meta.url);
const preview = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"), "start", "--hostname", hostname, "--port", normalizedPort,
], {
  env: {
    ...process.env,
    SITE_ENVIRONMENT: "local",
    SITE_URL: `http://${hostname}:${normalizedPort}`,
    SITE_INDEXING_ENABLED: "false",
  },
  stdio: "inherit",
});
preview.on("error", error => {
  console.error(error.message);
  process.exitCode = 1;
});
preview.on("exit", code => {
  process.exitCode = code ?? 1;
});
