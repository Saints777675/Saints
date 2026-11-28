---
name: saints-security
description: Revisar sessões, autorização por organização, RLS, dados de usuários e exposição de segredos na Saints.
---

# Segurança Saints

- Verifique a identidade pelo Supabase no servidor e a associação da conta à organização antes de acessar recursos. Perfis PF/PJ servem à apresentação. Confira os privilégios das colunas e a RLS pelos papéis da [arquitetura](../../../docs/BACKEND_ARCHITECTURE.md).
- Confira origem, tamanho, esquema e cache de respostas quando a alteração envolver uma API. Preserve o identificador da requisição e mantenha perguntas, tokens e dados privados fora dos logs.
- Para mudanças em Auth, use o provedor local simulado para exercitar callbacks e a renovação do cookie. Use PostgreSQL embarcado para mudanças de RLS. O [roteiro de homologação](../../../docs/HOMOLOGACAO.md) descreve a validação hospedada.
