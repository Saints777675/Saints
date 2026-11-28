---
name: codex-smart-router
description: Selecione modelo e esforço por complexidade ao usar smart-codex no terminal ou quando o usuário pedir roteamento econômico entre modelos do Codex.
---

Use `smart-codex --dry-run "tarefa"` no projeto para consultar a seleção real. Use o executável para uma execução nova quando solicitada pelo usuário. Ao chamar a ferramenta como agente, comunique cada troca automática com o modelo e esforço anteriores e novos. A skill orienta o chat atual e o CLI escolhe o modelo da nova execução. Evite iniciar uma segunda execução que edite os mesmos arquivos simultaneamente. Em uma execução iniciada pelo roteador, faça a tarefa diretamente e respeite as regras do projeto.
