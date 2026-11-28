def instructions(prompt, skills, failed):
    policy = ("Trabalhe apenas no escopo solicitado e no diretório atual. Preserve alterações existentes. "
              "Não leia segredos, .env ou credenciais. Não faça commit, push, deploy, chamadas externas "
              "ou alterações destrutivas. Solicite intervenção se necessário. "
              "Declare limitações e resultados reais. Não invoque o roteador recursivamente.")
    parts = [policy, "Tarefa do usuário:\n" + prompt]
    if skills:
        parts.append("Skills locais pertinentes: " + ", ".join(skills))
    if failed:
        parts.append("Continue das alterações existentes. Corrija somente a validação que falhou: " + failed)
    return "\n\n".join(parts)
