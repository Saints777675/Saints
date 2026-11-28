---
name: saints-testing
description: Escolher e executar as verificações da Saints para UI, regras de negócio, autenticação, API e migrations.
---

# Verificação Saints

- Execute `pnpm test:unit` para contratos e simulações e `pnpm test:db` para migrations, isolamento e concorrência. Use `pnpm test:auth` para cookies, sessões e fluxos privados no navegador com provedor simulado.
- Para testar a versão pública compilada, execute `pnpm build` antes de `pnpm test`. Use a matriz de navegadores do Playwright em mudanças compartilhadas. Use as capturas de `docs/design/` quando a aparência fizer parte do aceite.
- Registre no [relatório do MVP](../../../docs/MVP.md) o cenário executado, o ambiente e o resultado. Diferencie teste simulado, prévia local compilada e verificação em ambiente hospedado.
