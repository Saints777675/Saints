import json
import logging
from collections.abc import AsyncIterator
from contextlib import aclosing, asynccontextmanager
from secrets import compare_digest
from typing import Annotated
from uuid import UUID, uuid4

import httpx
from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse

from .chat import Limits, run_turn
from .config import Settings
from .contracts import ChatError, ChatInput, ConversationInput, Preferences
from .progress import ProgressiveTurns
from .provider import GeminiProvider, Provider
from .store import Actor, ConversationStore, SupabaseAuth, unauthorized

logger = logging.getLogger("uvicorn.error.saints.ai")
JSON_LIMIT = 35000
Page = Annotated[int, Query(ge=1, le=100)]


def response_error(request: Request, error: ChatError) -> JSONResponse:
    return JSONResponse({"error": {**error.payload(), "request_id": request.state.request_id}}, error.status)


async def get_actor(request: Request) -> Actor:
    settings = request.app.state.settings
    expected = settings.saints_ai_gateway_secret
    supplied = request.headers.get("x-saints-ai-gateway", "")
    if not expected or not compare_digest(expected.get_secret_value().encode(), supplied.encode()):
        raise unauthorized()
    if request.headers.get("x-saints-frontend-origin") != settings.frontend_origin:
        raise ChatError("forbidden", "A origem da Saints IA não foi autorizada.", 403)
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 8192:
        raise unauthorized()
    if request.app.state.auth is None:
        raise ChatError("auth_unavailable", "O acesso à Saints IA está indisponível.")
    return await request.app.state.auth.verify(token)


Authenticated = Annotated[Actor, Depends(get_actor)]


def get_store(request: Request, actor: Authenticated) -> ConversationStore:
    return ConversationStore(request.app.state.http, request.app.state.settings, actor)


Store = Annotated[ConversationStore, Depends(get_store)]


def persistent(request: Request):
    if not request.app.state.settings.ai_persistence_enabled:
        raise ChatError("history_unavailable", "O histórico ainda está indisponível neste ambiente.")


def create_app(settings: Settings, provider: Provider | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(timeout=10, follow_redirects=False) as http:
            gemini = GeminiProvider(settings) if settings.ready and provider is None else None
            app.state.http = http
            app.state.provider = provider or gemini
            app.state.auth = SupabaseAuth(http, settings) if settings.supabase_url and settings.supabase_publishable_key else None
            app.state.limits = Limits(settings)
            app.state.progress = ProgressiveTurns()
            try:
                yield
            finally:
                await app.state.progress.close()
                if gemini:
                    await gemini.close()

    app = FastAPI(
        title=settings.app_name, lifespan=lifespan, debug=False,
        docs_url=None, redoc_url=None, openapi_url=None,
    )
    app.state.settings = settings

    @app.middleware("http")
    async def protect(request: Request, call_next):
        request.state.request_id = uuid4().hex
        content_length = request.headers.get("content-length", "")
        if request.method in {"POST", "PATCH"} and (
            not content_length.isascii() or not content_length.isdigit()
            or len(content_length) > 6 or int(content_length) > JSON_LIMIT
        ):
            result = response_error(request, ChatError("too_large", "A solicitação excede o tamanho permitido.", 413))
        else:
            result = await call_next(request)
        result.headers["X-Request-Id"] = request.state.request_id
        result.headers["Cache-Control"] = "private, no-store"
        result.headers["X-Content-Type-Options"] = "nosniff"
        result.headers["Referrer-Policy"] = "no-referrer"
        return result

    @app.exception_handler(ChatError)
    async def handle_error(request: Request, error: ChatError):
        return response_error(request, error)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, _error):
        return response_error(request, ChatError("invalid", "Confira os dados enviados.", 422))

    @app.exception_handler(Exception)
    async def unhandled(request: Request, _error):
        logger.error("status=unexpected request_id=%s", request.state.request_id)
        return response_error(request, ChatError("unavailable", "A Saints IA está temporariamente indisponível."))

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.get("/ready")
    async def ready():
        return JSONResponse({"status": "ready" if settings.ready else "unavailable"}, 200 if settings.ready else 503)

    @app.get("/api/v1/ai/preferences")
    async def preferences(request: Request, store: Store):
        enabled = request.app.state.settings.ai_persistence_enabled
        prefs = await store.preferences() if enabled else Preferences()
        return {"data": {**prefs.model_dump(), "history_available": enabled}}

    @app.patch("/api/v1/ai/preferences")
    async def update_preferences(data: Preferences, request: Request, store: Store):
        persistent(request)
        if data.memory_enabled and not data.history_enabled:
            raise ChatError("invalid", "Ative o histórico para usar contexto de outras mensagens.", 400)
        return {"data": {**(await store.set_preferences(data)).model_dump(), "history_available": True}}

    @app.get("/api/v1/ai/usage")
    async def usage(request: Request, actor: Authenticated):
        return {"data": request.app.state.limits.usage(actor.id)}

    @app.get("/api/v1/conversations")
    async def conversations(request: Request, store: Store, page: Page = 1):
        persistent(request)
        return {"data": await store.list_conversations(page)}

    @app.post("/api/v1/conversations", status_code=201)
    async def create_conversation(data: ConversationInput, request: Request, store: Store):
        persistent(request)
        return {"data": await store.create(data.title)}

    @app.get("/api/v1/conversations/{conversation_id}")
    async def read_conversation(conversation_id: UUID, request: Request, store: Store):
        persistent(request)
        return {"data": await store.conversation(conversation_id)}

    @app.patch("/api/v1/conversations/{conversation_id}")
    async def rename_conversation(conversation_id: UUID, data: ConversationInput, request: Request, store: Store):
        persistent(request)
        return {"data": await store.conversation(conversation_id, "PATCH", data.title)}

    @app.delete("/api/v1/conversations/{conversation_id}")
    async def delete_conversation(conversation_id: UUID, request: Request, store: Store):
        persistent(request)
        return {"data": {"id": (await store.conversation(conversation_id, "DELETE"))["id"]}}

    @app.get("/api/v1/conversations/{conversation_id}/messages")
    async def messages(conversation_id: UUID, request: Request, store: Store, page: Page = 1):
        persistent(request)
        await store.conversation(conversation_id)
        rows = await store.messages(conversation_id, 41, (page - 1) * 40)
        return {"data": {"items": rows[-40:], "has_more": len(rows) > 40}}

    @app.post("/api/v1/ai/chat")
    async def chat(data: ChatInput, request: Request, actor: Authenticated, store: Store):
        output: list[str] = []
        complete = {}
        async for event, payload in turn(data, request, actor, store):
            if event == "delta":
                output.append(payload["text"])
            elif event == "done":
                complete = payload
        return {"data": {"answer": "".join(output), **complete}}

    @app.post("/api/v1/ai/chat/stream")
    async def chat_stream(data: ChatInput, request: Request, actor: Authenticated, store: Store):
        async def events() -> AsyncIterator[str]:
            try:
                async with aclosing(turn(data, request, actor, store)) as response:
                    async for event, payload in response:
                        yield f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
            except ChatError as error:
                yield f"event: error\ndata: {json.dumps(error.payload(), ensure_ascii=False)}\n\n"
            except Exception:
                logger.error("status=stream_error request_id=%s", request.state.request_id)
                payload = ChatError("unavailable", "A Saints IA está temporariamente indisponível.").payload()
                yield f"event: error\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"

        return StreamingResponse(events(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})

    @app.post("/api/v1/ai/chat/progressive")
    async def start_progress(data: ChatInput, request: Request, actor: Authenticated, store: Store):
        return {"data": request.app.state.progress.start(actor.id, data.request_id, turn(data, request, actor, store))}

    @app.get("/api/v1/ai/chat/progressive/{key}")
    async def read_progress(key: UUID, request: Request, actor: Authenticated):
        return {"data": request.app.state.progress.get(actor.id, key)}

    @app.delete("/api/v1/ai/chat/progressive/{key}")
    async def cancel_progress(key: UUID, request: Request, actor: Authenticated):
        await request.app.state.progress.cancel(actor.id, key)
        return {"data": {"id": str(key)}}

    def turn(data: ChatInput, request: Request, actor: Actor, store: ConversationStore):
        return run_turn(data, actor, store, settings, request.app.state.provider, request.app.state.limits)

    return app


app = create_app(Settings())
