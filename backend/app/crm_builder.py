import asyncio
from contextlib import aclosing

from pydantic import ValidationError

from .chat import Limits, require_private_free
from .config import Settings
from .contracts import ChatError, CrmBuilderInput, CrmBuilderPlan
from .personalization import GenerationContext
from .provider import Provider
from .store import Actor, ConversationStore


async def generate_crm_plan(
    data: CrmBuilderInput, actor: Actor, store: ConversationStore,
    settings: Settings, provider: Provider | None, limits: Limits,
) -> CrmBuilderPlan:
    if not settings.ready or provider is None:
        raise ChatError("unavailable", "A geração está indisponível neste ambiente.")
    if len(data.description) > settings.ai_max_input_chars:
        raise ChatError("invalid", "Sua descrição excede o limite de caracteres.", 400)
    require_private_free(data.description)
    limits.claim(actor.id, data.request_id)
    try:
        chunks: list[str] = []
        size = 0
        async with asyncio.timeout(settings.ai_request_timeout_seconds):
            if settings.ai_persistence_enabled:
                reservation = await store.reserve(data.request_id)
                if reservation == "duplicate":
                    raise ChatError("duplicate", "Esta descrição já foi enviada.", 409)
                if reservation != "accepted":
                    raise ChatError("limit", "O limite de solicitações foi atingido. Tente mais tarde.", 429)

            async with aclosing(provider.stream(
                [{"role": "user", "content": data.description}], GenerationContext(effort="fast", crm_builder=True),
            )) as stream:
                async for piece in stream:
                    size += len(piece.text)
                    if size > 7000:
                        raise ChatError("invalid_preview", "A sugestão excedeu o tamanho permitido.")
                    chunks.append(piece.text)
        plan = CrmBuilderPlan.model_validate_json("".join(chunks))
        require_private_free(plan.model_dump_json())
        return plan
    except ValidationError:
        raise ChatError("invalid_preview", "A Saints IA não retornou uma configuração válida.") from None
    except TimeoutError:
        raise ChatError("timeout", "A Saints IA demorou demais. Tente novamente.", 504) from None
    finally:
        limits.active.discard(actor.id)
