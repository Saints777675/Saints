const sitePort = Number(process.env.SAINTS_SUPPORT_TEST_PORT ?? "3283");
if (!Number.isInteger(sitePort) || sitePort < 1025 || sitePort > 65534) {
  throw new Error("A porta da suíte de Atendimento é inválida.");
}

export const supportTestSite = `http://127.0.0.1:${sitePort}`;
export const supportTestProvider = `http://127.0.0.1:${sitePort - 1}`;
export const supportTestBackend = `http://127.0.0.1:${sitePort + 1}`;
export { sitePort as supportTestPort };
