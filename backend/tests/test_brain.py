import asyncio
import time
from collections.abc import AsyncIterator
from threading import Event
from typing import Annotated
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import Header
from fastapi.testclient import TestClient
from jwt.algorithms import RSAAlgorithm

from app.chat import Limits
from app.config import Settings
from app.contracts import AssistantProfile, ChatError, Preferences
from app.main import create_app, get_store
from app.personalization import relevant_memories, thinking_level
from app.provider import Piece
from app.store import Actor, SupabaseAuth, unauthorized

ACTOR = UUID("10000000-0000-4000-8000-000000000001")
OTHER = UUID("10000000-0000-4000-8000-000000000002")
GATEWAY = "local-test-gateway-" + "a" * 32
HEADERS = {
    "x-saints-ai-gateway": GATEWAY, "authorization": "Bearer test-user",
    "x-saints-frontend-origin": "http://localhost:3000",
}


def settings(**overrides):
    return Settings(_env_file=None, **{
        "gemini_api_key": "fake-google-credential-for-test",
        "supabase_url": "https://database.example",
        "supabase_publishable_key": "sb_publishable_saints_test",
        "saints_ai_gateway_secret": GATEWAY,
        **overrides,
    })


class MockGemini:
    def __init__(self, failure: str | None = None):
        self.calls = []
        self.failure = failure

    async def stream(self, messages, agenda=None) -> AsyncIterator[Piece]:
        self.calls.append((messages, agenda))
        if self.failure == "quota":
            raise ChatError("provider_quota", "A cota do Gemini foi atingida.", 429)
        if self.failure == "timeout":
            await asyncio.sleep(1)
        yield Piece("Abra ", 20, 0)
        yield Piece("Orçamentos.", 20, 4)


class MemoryHistory:
    def __init__(self):
        self.items = {}
        self.turns = {}
        self.prefs = Preferences()
        self.personal_profile = AssistantProfile()
        self.saved_memories = {}
        self.ratings = {}

    async def preferences(self, initialize=False):
        return self.prefs

    async def set_preferences(self, prefs):
        self.prefs = prefs
        return prefs

    async def create(self, title):
        if not self.prefs.history_enabled:
            raise ChatError("forbidden", "Histórico desativado.", 403)
        key = uuid4()
        self.items[key] = {"id": str(key), "title": title}
        self.turns[key] = []
        return self.items[key]

    async def list_conversations(self, _page, search=None, archived=False):
        return {"items": [
            item for item in self.items.values() if bool(item.get("archived")) == archived
            and (not search or search.casefold() in item["title"].casefold())
        ], "has_more": False}

    async def conversation(self, key, method="GET", updates=None):
        if key not in self.items:
            raise ChatError("not_found", "Conversa indisponível.", 404)
        if method == "DELETE":
            del self.turns[key]
            return self.items.pop(key)
        if updates:
            self.items[key].update(updates)
        return self.items[key]

    async def profile(self):
        return self.personal_profile

    async def set_profile(self, value):
        self.personal_profile = value
        return value

    async def create_memory(self, value):
        key = uuid4()
        self.saved_memories[key] = {"id": str(key), **value.model_dump(mode="json")}
        return self.saved_memories[key]

    async def list_memories(self, _page):
        return {"items": list(self.saved_memories.values()), "has_more": False}

    async def memory_candidates(self, project):
        return [row for row in self.saved_memories.values() if row["project_id"] is None or row["project_id"] == project]

    async def change_memory(self, key, content=None):
        if key not in self.saved_memories:
            raise ChatError("not_found", "Memória indisponível.", 404)
        if content is None:
            return self.saved_memories.pop(key)
        self.saved_memories[key]["content"] = content
        return self.saved_memories[key]

    async def messages(self, key, limit, offset=0):
        newest = self.turns[key][::-1][offset:offset + limit]
        return newest[::-1]

    async def answer_ratings(self, key, _turns):
        return self.ratings.get(key, {})

    async def rate_answer(self, key, data):
        if not any(turn.get("turn_id") == str(data.turn_id) and turn["role"] == "assistant" for turn in self.turns[key]):
            raise ChatError("not_found", "Resposta indisponível.", 404)
        self.ratings.setdefault(key, {})[str(data.turn_id)] = data.useful

    async def reserve(self, _key):
        return "accepted"

    async def append(self, key, request, question, answer):
        self.turns[key].extend([
            {"id": str(uuid4()), "turn_id": str(request), "role": "user", "content": question},
            {"id": str(uuid4()), "turn_id": str(request), "role": "assistant", "content": answer},
        ])


def message(text="Como anoto um pedido?", **payload):
    return {"request_id": str(uuid4()), "message": text, "acknowledge_privacy": True, **payload}


def test_supabase_jwks_validates_signature_issuer_audience_and_expiration():
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = RSAAlgorithm.to_jwk(private.public_key(), as_dict=True)
    jwk.update({"kid": "fixture", "alg": "RS256", "use": "sig"})
    valid = {"sub": str(ACTOR), "iss": "https://database.example/auth/v1",
             "aud": "authenticated", "role": "authenticated", "exp": int(time.time() + 60)}

    async def verify():
        async with httpx.AsyncClient(transport=httpx.MockTransport(
            lambda _request: httpx.Response(200, json={"keys": [jwk]})
        )) as http:
            auth = SupabaseAuth(http, settings())
            def sign(claims):
                return jwt.encode(claims, private, algorithm="RS256", headers={"kid": "fixture"})
            assert (await auth.verify(sign(valid))).id == ACTOR
            for change in [{"aud": "public"}, {"iss": "https://other.example/auth/v1"},
                           {"exp": int(time.time() - 60)}, {"is_anonymous": True}]:
                with pytest.raises(ChatError, match="Entre na Saints"):
                    await auth.verify(sign({**valid, **change}))
            with pytest.raises(ChatError, match="Entre na Saints"):
                await auth.verify("invalid-jwt")

    asyncio.run(verify())


def assemble(model, **overrides):
    app = create_app(settings(**overrides), model)
    stores = {ACTOR: MemoryHistory(), OTHER: MemoryHistory()}

    async def verify(token):
        if token not in {"test-user", "test-other"}:
            raise unauthorized()
        return Actor(ACTOR if token == "test-user" else OTHER, token)

    return app, stores, verify


def test_stream_limits_privacy_and_gateway():
    model = MockGemini()
    app, stores, verify = assemble(model, ai_max_requests_per_minute=1)
    app.dependency_overrides[get_store] = lambda: stores[ACTOR]
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        path = "/api/v1/ai/chat/stream"
        assert browser.get("/health").json() == {"status": "ok"}
        assert browser.get("/ready").status_code == 200
        assert browser.post(path, json=message()).status_code == 401
        foreign = {**HEADERS, "x-saints-frontend-origin": "https://other.example"}
        assert browser.post(path, headers=foreign, json=message()).status_code == 403
        assert browser.post(path, headers=HEADERS, json=message(acknowledge_privacy=False)).status_code == 422
        denied = browser.post(path, headers=HEADERS, json=message("Escreva a resposta para alice@example.com"))
        assert "private_data" in denied.text
        assert not model.calls
        data = message()
        result = browser.post(path, headers=HEADERS, json=data)
        assert result.headers["content-type"].startswith("text/event-stream")
        assert result.headers["cache-control"] == "private, no-store"
        assert "event: done" in result.text and "Orçamentos." in result.text
        assert "duplicate" in browser.post(path, headers=HEADERS, json=data).text
        assert "limite de uso da Saints IA" in browser.post(path, headers=HEADERS, json=message()).text
        assert len(model.calls) == 1
        assert browser.get("/api/v1/ai/usage", headers=HEADERS).json()["data"]["minute"] == 1


def test_unhandled_errors_do_not_log_or_return_exception_detail(caplog):
    app = create_app(settings(), MockGemini())
    unsafe_detail = "CONTEUDO_INTERNO_FICTICIO"

    @app.get("/test-unhandled")
    async def fail():
        raise RuntimeError(unsafe_detail)

    with TestClient(app) as browser:
        result = browser.get("/test-unhandled")
    assert result.status_code == 503
    assert result.headers["cache-control"] == "private, no-store"
    assert result.headers["x-request-id"] == result.json()["error"]["request_id"]
    assert unsafe_detail not in result.text
    assert unsafe_detail not in caplog.text


def test_history_is_optional_isolated_and_delete_cascades_in_store():
    model = MockGemini()
    app, stores, verify = assemble(model, ai_persistence_enabled=True)

    def store_for_request(authorization: Annotated[str, Header()]):
        return stores[ACTOR if authorization.endswith("test-user") else OTHER]

    app.dependency_overrides[get_store] = store_for_request
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        base = "/api/v1/"
        other_headers = {**HEADERS, "authorization": "Bearer test-other"}
        assert browser.get(base + "ai/preferences", headers=HEADERS).json()["data"]["history_enabled"] is False
        update = browser.patch(base + "ai/preferences", headers=HEADERS, json={"history_enabled": True, "memory_enabled": True})
        assert update.status_code == 200
        response = browser.post(base + "ai/chat", headers=HEADERS, json=message())
        saved = response.json()["data"]["conversation_id"]
        temporary = browser.post(base + "ai/chat", headers=HEADERS, json=message(temporary=True))
        assert temporary.json()["data"]["conversation_id"] is None
        assert len(stores[ACTOR].items) == 1
        endpoint = base + "conversations/" + saved
        assert browser.get(endpoint + "/messages", headers=other_headers).status_code == 404
        assert browser.delete(endpoint, headers=other_headers).status_code == 404
        assert browser.get(endpoint + "/messages", headers=HEADERS).json()["data"]["items"][0]["role"] == "user"
        browser.post(base + "ai/chat", headers=HEADERS, json=message(conversation_id=saved))
        assert len(model.calls[-1][0]) == 3
        assert browser.patch(endpoint, headers=HEADERS, json={"title": "Orçamentos"}).json()["data"]["title"] == "Orçamentos"
        assert browser.delete(endpoint, headers=HEADERS).status_code == 200
        assert browser.get(endpoint + "/messages", headers=HEADERS).status_code == 404
        assert browser.get(base + "conversations", headers=HEADERS).json()["data"]["items"] == []


def test_progress_shows_partial_answer_and_isolates_accounts():
    finish = Event()

    class SlowModel:
        async def stream(self, messages, agenda=None):
            yield Piece("Primeiro trecho. ")
            await asyncio.to_thread(finish.wait, 5)
            yield Piece("Resposta concluída.")

    app, stores, verify = assemble(SlowModel())
    app.dependency_overrides[get_store] = lambda: stores[ACTOR]
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        endpoint = "/api/v1/ai/chat/progressive"
        data = message()
        key = endpoint + "/" + data["request_id"]
        other = {**HEADERS, "authorization": "Bearer test-other"}
        assert browser.post(endpoint, headers=HEADERS, json=data).status_code == 200
        assert browser.post(endpoint, headers=HEADERS, json=message()).status_code == 429
        assert len(app.state.progress.jobs) == 1
        assert browser.get(key).status_code == 401
        assert browser.get(key, headers=other).status_code == 404
        assert browser.delete(key, headers=other).status_code == 200
        response = browser.get(key, headers=HEADERS)
        assert response.headers["cache-control"] == "private, no-store"
        assert response.json()["data"]["done"] is False
        assert response.json()["data"]["answer"] == "Primeiro trecho. "
        finish.set()
        deadline = time.monotonic() + 3
        result = browser.get(key, headers=HEADERS).json()["data"]
        while not result["done"] and time.monotonic() < deadline:
            time.sleep(0.025)
            result = browser.get(key, headers=HEADERS).json()["data"]
        assert result["done"] is True and result["answer"] == "Primeiro trecho. Resposta concluída."
        assert browser.delete(key, headers=HEADERS).status_code == 200
        assert browser.get(key, headers=HEADERS).status_code == 404


@pytest.mark.parametrize(("cause", "status", "code"), [("quota", 429, "provider_quota"), ("timeout", 504, "timeout")])
def test_provider_errors_are_mapped(cause, status, code):
    app, stores, verify = assemble(MockGemini(cause), ai_request_timeout_seconds=0.05)
    app.dependency_overrides[get_store] = lambda: stores[ACTOR]
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        result = browser.post("/api/v1/ai/chat", headers=HEADERS, json=message())
        assert result.status_code == status
        assert result.json()["error"]["code"] == code
        assert not app.state.limits.active


def test_limits_reserve_a_slot_before_provider():
    limits = Limits(settings(ai_max_concurrent=1))
    limits.claim(ACTOR, uuid4())
    with pytest.raises(ChatError, match="Aguarde"):
        limits.claim(OTHER, uuid4())


def test_monthly_limits_count_previous_days_and_expire(monkeypatch):
    from app import chat

    now = [100.0]
    monkeypatch.setattr(chat.time, "monotonic", lambda: now[0])
    limits = Limits(settings(ai_max_requests_per_month=1, ai_global_requests_per_month=2))
    limits.claim(ACTOR, uuid4())
    limits.active.clear()
    now[0] += chat.DAY_SECONDS
    assert limits.usage(ACTOR)["day"] == 0
    with pytest.raises(ChatError, match="limite"):
        limits.claim(ACTOR, uuid4())
    limits.claim(OTHER, uuid4())
    limits.active.clear()
    with pytest.raises(ChatError, match="limite"):
        limits.claim(uuid4(), uuid4())
    now[0] = 100 + chat.MONTH_SECONDS
    limits.claim(ACTOR, uuid4())


def test_profile_memory_controls_and_temporary_context():
    model = MockGemini()
    app, stores, verify = assemble(model, ai_persistence_enabled=True, ai_personalization_enabled=True)
    def store_for_request(authorization: Annotated[str, Header()]):
        return stores[OTHER] if authorization.endswith("test-other") else stores[ACTOR]

    app.dependency_overrides[get_store] = store_for_request
    base = "/api/v1/ai/"
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        note = {"category": "preference", "content": "Resumo semanal em tópicos curtos"}
        other = {**HEADERS, "authorization": "Bearer test-other"}
        assert browser.post(base + "memory", json=note, headers=HEADERS).status_code == 403
        prefs = {"mode": "analyst", "detail": "brief", "memory_enabled": True}
        assert browser.patch(base + "profile", json=prefs, headers=HEADERS).status_code == 200
        assert browser.patch(base + "profile", json={**prefs, "model": "arbitrary"}, headers=HEADERS).status_code == 422
        key = browser.post(base + "memory", json=note, headers=HEADERS).json()["data"]["id"]
        assert browser.get(base + "memory", headers=other).json()["data"]["items"] == []
        assert browser.delete(base + "memory/" + key, headers=other).status_code == 404
        question = "Organize meu resumo semanal"
        stored = browser.post(base + "chat", json=message(question), headers=HEADERS)
        assert stored.status_code == 200
        assert model.calls[-1][1].memories == (note["content"],)
        assert "inferências" in model.calls[-1][1].preferences()
        temporary = browser.post(base + "chat", json=message(question, temporary=True), headers=HEADERS)
        assert temporary.status_code == 200
        assert model.calls[-1][1].memories == ()
        assert model.calls[-1][1].profile.mode == "assistant"
        assert browser.delete(base + "memory/" + key, headers=HEADERS).status_code == 200


def test_context_selection_and_effort_are_bounded():
    assert relevant_memories("Planejar reuniões semanais", [
        "Prefiro reuniões semanais curtas", "Orçamento trimestral", "Reuniões às quartas",
    ]) == ("Prefiro reuniões semanais curtas", "Reuniões às quartas")
    assert thinking_level("auto", 20) == "minimal"
    assert thinking_level("auto", 2200) == "low"
    assert thinking_level("advanced", 20) == "medium"
