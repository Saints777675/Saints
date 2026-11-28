import { checkEnvironment, stages } from "../src/config/environment.ts";

const stage = process.argv[2] ?? "local";
if (!stages.includes(stage)) {
  console.error("Informe um perfil válido: local, preview, staging ou production.");
  process.exitCode = 2;
} else {
  const issues = checkEnvironment(stage);
  if (issues.length) {
    for (const issue of issues) console.error(issue);
    process.exitCode = 1;
  } else {
    console.log(`Configuração válida para ${stage}.`);
  }
}
