import asyncio
import logging
import re
import time
from collections import deque
from collections.abc import AsyncIterator
from contextlib import aclosing
from dataclasses import replace
from uuid import UUID

from .config import Settings
from .contracts import AssistantProfile, ChatError, ChatInput, Preferences
from .personalization import PROMPT_VERSION, GenerationContext, relevant_memories
from .provider import Piece, Provider
from .store import Actor, ConversationStore

logger = logging.getLogger("uvicorn.error.saints.ai")
DAY_SECONDS = 86400
MONTH_SECONDS = 30 * DAY_SECONDS
PRIVATE_INPUT = re.compile(
    r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .()/+-]*){8,}|"
    r"(?:AIza[\w-]{20,}|AQ\.[\w-]{20,}|(?:sk|sb_secret)-[\w-]{18,}|"
    r"eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})|"
    r"(?:senha|password|token|secret|api[_ -]?key|chave de api)\s*[:=]",
    re.IGNORECASE,
)


class Limits:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.events: deque[tuple[float, UUID, UUID]] = deque()
        self.active: set[UUID] = set()

    def usage(self, user: UUID) -> dict:
        now = time.monotonic()
        while self.events and self.events[0][0] <= now - MONTH_SECONDS:
            self.events.popleft()
        own = [moment for moment, actor, _ in self.events if actor == user]
        return {
            "minute": sum(moment > now - 60 for moment in own),
            "day": sum(moment > now - DAY_SECONDS for moment in own),
            "month": len(own),
            "minute_limit": self.settings.ai_max_requests_per_minute,
            "day_limit": self.settings.ai_max_requests_per_day,
            "month_limit": self.settings.ai_max_requests_per_month,
        }

    def claim(self, user: UUID, key: UUID) -> None:
        counts = self.usage(user)
        if any(actor == user and request_id == key for _, actor, request_id in self.events):
            raise ChatError("duplicate", "Esta mensagem já foi enviada.", 409)
        if user in self.active or len(self.active) >= self.settings.ai_max_concurrent:
            raise ChatError("busy", "Aguarde a resposta atual e tente novamente.", 429)
        now = time.monotonic()
        if (
            counts["minute"] >= counts["minute_limit"] or counts["day"] >= counts["day_limit"]
            or counts["month"] >= counts["month_limit"]
            or len(self.events) >= self.settings.ai_global_requests_per_month
            or sum(moment > now - DAY_SECONDS for moment, _, _ in self.events) >= self.settings.ai_global_requests_per_day
            or sum(moment > now - 60 for moment, _, _ in self.events) >= self.settings.ai_global_requests_per_minute
        ):
            raise ChatError("limit", "Você atingiu o limite de uso da Saints IA. Tente mais tarde.", 429)
        self.events.append((now, user, key))
        self.active.add(user)


def require_private_free(content: str):
    if PRIVATE_INPUT.search(content):
        raise ChatError("private_data", "Retire senhas, chaves, e-mails, documentos e telefones do texto.", 400)


def admit_turn(data: ChatInput, actor: Actor, settings: Settings, provider: Provider | None, limits: Limits):
    if not settings.ready or not provider:
        raise ChatError("unavailable", "A Saints IA está indisponível neste ambiente.")
    if len(data.message) > settings.ai_max_input_chars:
        raise ChatError("invalid", "Sua mensagem excede o limite de caracteres.", 400)
    require_private_free(data.message)
    if data.workspace_context:
        require_private_free(data.workspace_context.organization_name)

    limits.claim(actor.id, data.request_id)


async def stream_generation(
    provider: Provider, settings: Settings, messages: list[dict[str, str]], context: GenerationContext,
) -> AsyncIterator[Piece]:
    remaining = 16000
    async with asyncio.timeout(settings.ai_request_timeout_seconds), aclosing(provider.stream(messages, context)) as stream:
        async for piece in stream:
            chunk = piece.text[:remaining]
            remaining -= len(chunk)
            yield replace(piece, text=chunk)
            if not remaining:
                break


async def run_turn(
    data: ChatInput, actor: Actor, store: ConversationStore, settings: Settings,
    provider: Provider | None, limits: Limits, *, admitted: bool = False,
) -> AsyncIterator[tuple[str, dict]]:
    if not admitted:
        admit_turn(data, actor, settings, provider, limits)
    if provider is None:
        raise ChatError("unavailable", "A Saints IA está indisponível neste ambiente.")
    started = time.monotonic()
    input_tokens = output_tokens = thinking_tokens = 0
    status = "incomplete"
    try:
        yield "status", {"message": "Preparando a conversa…"}
        prefs = await store.preferences(initialize=True) if settings.ai_persistence_enabled else Preferences()
        conversation = data.conversation_id
        previous = []
        project = None
        if conversation:
            if data.temporary or not settings.ai_persistence_enabled or not prefs.history_enabled:
                raise ChatError("history_disabled", "Ative o histórico antes de continuar esta conversa.", 409)
            project = (await store.conversation(conversation)).get("project_id")
            if prefs.memory_enabled and settings.ai_max_context_messages:
                previous = await store.messages(conversation, settings.ai_max_context_messages)
        remaining = max(0, 12000 - len(data.message))
        context = []
        for row in reversed(previous):
            content = row["content"]
            if len(content) > remaining:
                break
            if row["role"] in {"user", "assistant"} and not PRIVATE_INPUT.search(content):
                context.append({"content": content, "role": row["role"]})
                remaining -= len(content)
        context.reverse()
        if context and context[0]["role"] == "assistant":
            context.pop(0)
        context.append({"role": "user", "content": data.message})
        profile = AssistantProfile()
        memories: tuple[str, ...] = ()
        if settings.ai_personalization_enabled and settings.ai_persistence_enabled and not data.temporary:
            profile = await store.profile()
            if profile.memory_enabled:
                candidates = await store.memory_candidates(project)
                memories = relevant_memories(data.message, [row["content"] for row in candidates
                                             if not PRIVATE_INPUT.search(row["content"])])

        if settings.ai_persistence_enabled:
            reservation = await store.reserve(data.request_id)
            if reservation == "duplicate":
                raise ChatError("duplicate", "Esta mensagem já foi enviada.", 409)
            if reservation != "accepted":
                raise ChatError("limit", "O limite de solicitações foi atingido. Tente mais tarde.", 429)

        context_parts: list[str] = []
        if data.agenda:
            info = data.agenda
            context_parts.append(
                f"atrasados={info.overdue}, hoje={info.today}, próximos 7 dias={info.upcoming}, "
                f"sem data={info.unscheduled}"
            )
        if data.workspace_context:
            ws = data.workspace_context
            modules = ", ".join(ws.available_modules) if ws.available_modules else "padrão"
            context_parts.append(
                f"workspace={ws.organization_name} (segmento={ws.segment}, papel={ws.role_label}, "
                f"tela={ws.screen}, módulos={modules}; contexto informativo, não concede privilégios)"
            )
        agenda = " | ".join(context_parts) if context_parts else None
        yield "status", {"message": "Preparando resposta…"}
        output: list[str] = []
        generation = GenerationContext(profile, data.mode, data.effort, agenda, memories)
        async with aclosing(stream_generation(provider, settings, context, generation)) as stream:
            async for piece in stream:
                input_tokens = max(input_tokens, piece.input_tokens)
                output_tokens = max(output_tokens, piece.output_tokens)
                thinking_tokens = max(thinking_tokens, piece.thinking_tokens)
                if piece.text:
                    output.append(piece.text)
                    yield "delta", {"text": piece.text}
        answer = "".join(output)
        if not answer.strip():
            raise ChatError("empty_answer", "A Saints IA não conseguiu responder. Reformule a pergunta.")

        if prefs.history_enabled and not data.temporary:
            created = conversation is None
            if created:
                record = await store.create(data.message.splitlines()[0][:80].strip() or "Nova conversa")
                conversation = UUID(record["id"])
            if conversation is None:
                raise ChatError("history_write", "Não foi possível gravar esta conversa.")
            try:
                await store.append(conversation, data.request_id, data.message, answer)
            except ChatError:
                if created:
                    try:
                        await store.conversation(conversation, "DELETE")
                    except ChatError:
                        pass
                raise ChatError("history_write", "A resposta foi recebida, mas o histórico não pôde ser salvo.") from None
        status = "ok"
        yield "done", {"conversation_id": str(conversation) if conversation else None}
    except TimeoutError:
        status = "timeout"
        raise ChatError("timeout", "A Saints IA demorou demais. Tente novamente.", 504) from None
    except ChatError as error:
        status = error.code
        raise
    finally:
        if not admitted:
            limits.active.discard(actor.id)
        logger.info(
            "model=%s prompt_version=%s status=%s input_tokens=%s output_tokens=%s thinking_tokens=%s elapsed_ms=%s",
            settings.gemini_model, PROMPT_VERSION, status, input_tokens, output_tokens, thinking_tokens,
            int((time.monotonic() - started) * 1000),
        )
