import argparse
import asyncio
from contextlib import aclosing

from .config import load_settings
from .contracts import ChatError
from .personalization import GenerationContext
from .provider import GeminiProvider


async def run_probe() -> int:
    try:
        settings = load_settings()
    except RuntimeError:
        print("Configuração inválida. Confira os nomes e formatos em backend/.env.example.")
        return 2
    if not settings.gemini_api_key:
        print("GEMINI_API_KEY ausente. Configure o arquivo backend/.env.")
        return 2

    provider = GeminiProvider(settings.model_copy(update={
        "ai_max_output_tokens": 64, "ai_request_timeout_seconds": 15,
    }))
    try:
        prompt = [{"role": "user", "content": "Escreva apenas: Teste Saints concluído."}]
        output: list[str] = []
        async with asyncio.timeout(15), aclosing(provider.stream(prompt, GenerationContext(effort="fast"))) as stream:
            async for piece in stream:
                output.append(piece.text)
        if not any(text.strip() for text in output):
            print("O provedor respondeu sem texto utilizável.")
            return 1
        print("Gemini respondeu ao teste sintético.")
        return 0
    except ChatError as error:
        print(f"Teste sem resposta válida ({error.code}). {error.message}")
        return 1
    except TimeoutError:
        print("O teste excedeu o prazo de 15 segundos.")
        return 1
    finally:
        await provider.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Verifica a geração de texto no Gemini com dados fictícios.")
    parser.add_argument("--confirm-free-project", action="store_true", help="A chave pertence a um projeto Free.")
    args = parser.parse_args()
    if not args.confirm_free_project:
        parser.error("Confirme o projeto Free no Google AI Studio antes de executar a chamada real.")
    return asyncio.run(run_probe())


if __name__ == "__main__":
    raise SystemExit(main())
