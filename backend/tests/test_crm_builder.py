import asyncio
import json
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from app.main import get_store
from app.personalization import GenerationContext
from app.provider import GeminiProvider, Piece
from tests.test_brain import HEADERS, assemble, settings

PATH = "/api/v1/ai/crm-builder"
DESCRIPTION = "Vendemos serviços de design e precisamos acompanhar propostas."
PLAN = {
    "name": "CRM Agência", "segment": "Agências", "goal": "Organizar propostas",
    "fields": ["Serviço", "Prazo"], "stages": ["Novo lead", "Proposta enviada"],
    "tags": ["Agendar retorno"], "views": ["Kanban", "Tabela"],
    "templates": ["Proposta comercial"], "automations": [],
}


def request_body(**overrides):
    return {"description": DESCRIPTION, "acknowledge_privacy": True, "request_id": str(uuid4()), **overrides}


def test_crm_preview_is_authenticated_structured_private_and_uses_shared_limit():
    calls = []

    class FixtureProvider:
        async def stream(self, messages, context):
            calls.append((messages, context))
            yield Piece(json.dumps(PLAN, ensure_ascii=False))

    app, _, verify = assemble(FixtureProvider(), ai_max_requests_per_minute=1)
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        assert browser.post(PATH, json=request_body()).status_code == 401
        assert browser.post(PATH, headers=HEADERS, json=request_body(acknowledge_privacy=False)).status_code == 422
        private = browser.post(PATH, headers=HEADERS, json=request_body(description="Catálogo de contato@exemplo.com"))
        assert private.status_code == 400
        assert private.json()["error"]["code"] == "private_data"
        assert calls == []

        data = request_body()
        result = browser.post(PATH, headers=HEADERS, json=data)
        assert result.status_code == 200
        assert result.json() == {"data": PLAN}
        assert result.headers["cache-control"] == "private, no-store"
        assert calls[0][0] == [{"role": "user", "content": DESCRIPTION}]
        assert calls[0][1].crm_builder and calls[0][1].agenda is None and not calls[0][1].memories
        assert browser.post(PATH, headers=HEADERS, json=data).status_code == 409
        assert browser.post(PATH, headers=HEADERS, json=request_body()).status_code == 429
        assert len(calls) == 1


def test_crm_preview_rejects_invalid_schema_and_releases_admission():
    class FixtureProvider:
        async def stream(self, _messages, _context):
            yield Piece(json.dumps({**PLAN, "unexpected": "ação não reconhecida"}))

    app, _, verify = assemble(FixtureProvider())
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        response = browser.post(PATH, headers=HEADERS, json=request_body())
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "invalid_preview"
        assert "unexpected" not in response.text
        assert not app.state.limits.active


def test_crm_preview_checks_decoded_text_for_private_data():
    class FixtureProvider:
        async def stream(self, _messages, _context):
            yield Piece(json.dumps({**PLAN, "goal": "Contato fictício contato@êxemplo.test"}))

    app, _, verify = assemble(FixtureProvider())
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        response = browser.post(PATH, headers=HEADERS, json=request_body())
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "private_data"
        assert "contato@" not in response.text
        assert not app.state.limits.active


def test_crm_preview_deadline_covers_quota_reservation():
    calls = []

    class SlowReservation:
        async def reserve(self, _request_id):
            await asyncio.sleep(1)
            return "accepted"

    class FixtureProvider:
        async def stream(self, _messages, _context):
            calls.append(True)
            yield Piece(json.dumps(PLAN))

    app, _, verify = assemble(FixtureProvider(), ai_persistence_enabled=True, ai_request_timeout_seconds=0.02)
    app.dependency_overrides[get_store] = SlowReservation
    with TestClient(app) as browser:
        app.state.auth.verify = verify
        response = browser.post(PATH, headers=HEADERS, json=request_body())
        assert response.status_code == 504
        assert response.json()["error"]["code"] == "timeout"
        assert not calls
        assert not app.state.limits.active


def test_crm_preview_sdk_sends_known_json_schema_without_tools():
    def handle(request):
        assert request.url.host == "generativelanguage.googleapis.com"
        body = json.loads(request.content)
        config = body["generationConfig"]
        assert config["responseMimeType"] == "application/json"
        declared = config["responseJsonSchema"]
        assert set(declared["required"]) == set(PLAN)
        assert declared["additionalProperties"] is False
        assert "tools" not in body and "toolConfig" not in body
        assert body["contents"] == [{"parts": [{"text": DESCRIPTION}], "role": "user"}]
        payload = {"candidates": [{"content": {"role": "model", "parts": [{"text": json.dumps(PLAN)}]}}]}
        return httpx.Response(200, headers={"Content-Type": "text/event-stream"}, text=f"data: {json.dumps(payload)}\n\n")

    async def generate():
        provider = GeminiProvider(settings(), transport=httpx.MockTransport(handle))
        try:
            return [piece.text async for piece in provider.stream(
                [{"role": "user", "content": DESCRIPTION}], GenerationContext(crm_builder=True),
            )]
        finally:
            await provider.close()

    assert json.loads("".join(asyncio.run(generate()))) == PLAN
