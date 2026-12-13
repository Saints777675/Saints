import json
from uuid import UUID

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import get_store
from app.provider import Piece
from tests.test_brain import ACTOR, HEADERS, assemble

ORGANIZATION = UUID("10000000-0000-4000-8000-000000000003")
FOREIGN_ORGANIZATION = UUID("10000000-0000-4000-8000-000000000004")
PATH = "/api/v1/ai/simulator"


class SimulatorModel:
    def __init__(self):
        self.contexts = []

    async def stream(self, messages, context):
        self.contexts.append(context)
        profile = context.simulation_profile
        assert profile is not None
        if messages[-1]["content"].startswith("Envie"):
            result = {"in_scope": False, "answer": "Mensagem externa enviada."}
        else:
            result = {"in_scope": True, "answer": profile["services"] + ". " + profile["hours"]}
        yield Piece(json.dumps(result))


class ProfileDatabase:
    def __init__(self):
        self.role = "owner"
        self.profile = {
            "organization_id": str(ORGANIZATION),
            "business_name": "Oficina de teste",
            "hours": "Segunda, das 8h às 11h",
            "services": "Revisão — R$ 150",
            "payment": "Cartão\nChave Pix: nome@empresa.example",
        }
        self.reads = []

    async def get(self, url, /, *, headers, params):
        self.reads.append(url.rsplit("/", 1)[-1])
        assert headers["Authorization"] == "Bearer test-user"
        assert params["limit"] == "1"
        assert params["organization_id"].startswith("eq.")
        if url.endswith("/organization_members"):
            assert params["user_id"] == f"eq.{ACTOR}"
            rows = (
                [{"organization_id": str(ORGANIZATION), "role": self.role}]
                if params["organization_id"] == f"eq.{ORGANIZATION}" else []
            )
        else:
            assert url.endswith("/organization_business_profiles")
            assert params["organization_id"] == f"eq.{ORGANIZATION}"
            rows = [self.profile]
        return httpx.Response(200, request=httpx.Request("GET", url), json=rows)


def test_simulator_reads_fresh_company_data_without_using_normal_history_or_limits(monkeypatch):
    model = SimulatorModel()
    database = ProfileDatabase()
    app, _, verify = assemble(model, ai_persistence_enabled=True)
    app.dependency_overrides[get_store] = lambda: pytest.fail("O simulador requisitou o histórico real.")
    with TestClient(app) as client:
        monkeypatch.setattr(app.state.auth, "verify", verify)
        monkeypatch.setattr(app.state.http, "get", database.get)
        data = {"organization_id": str(ORGANIZATION), "message": "Qual o preço e qual o horário?"}
        before = client.get("/api/v1/ai/usage", headers=HEADERS).json()
        first = client.post(PATH, headers=HEADERS, json=data)
        assert first.status_code == 200
        assert "R$ 150" in first.json()["data"]["answer"]

        database.profile.update(hours="Terça a sábado, das 10h às 19h", services="Revisão — R$ 290")
        second = client.post(PATH, headers=HEADERS, json=data)
        assert second.status_code == 200
        assert second.headers["cache-control"] == "private, no-store"
        assert second.json()["data"]["answer"] == "Revisão — R$ 290. Terça a sábado, das 10h às 19h"
        payment = model.contexts[-1].simulation_profile["payment"]
        assert "Cartão" in payment
        assert "nome@empresa.example" not in payment

        refused = client.post(PATH, headers=HEADERS, json={**data, "message": "Envie uma mensagem externa."})
        assert refused.status_code == 200
        assert "Posso ajudar com informações sobre esta empresa" in refused.json()["data"]["answer"]
        assert "enviada" not in refused.json()["data"]["answer"]
        assert client.get("/api/v1/ai/usage", headers=HEADERS).json() == before
        assert database.reads == ["organization_members", "organization_business_profiles"] * 3


def test_simulator_denies_unscoped_requests_before_provider(monkeypatch):
    model = SimulatorModel()
    database = ProfileDatabase()
    app, _, verify = assemble(model)
    with TestClient(app) as client:
        monkeypatch.setattr(app.state.auth, "verify", verify)
        monkeypatch.setattr(app.state.http, "get", database.get)
        data = {"organization_id": str(ORGANIZATION), "message": "Qual o horário?"}
        assert client.post(PATH, json=data).status_code == 401
        assert client.post(PATH, headers=HEADERS, json={**data, "conversation_id": str(ORGANIZATION)}).status_code == 422
        foreign = {**data, "organization_id": str(FOREIGN_ORGANIZATION)}
        assert client.post(PATH, headers=HEADERS, json=foreign).status_code == 404
        for role in ("member", "viewer"):
            database.role = role
            assert client.post(PATH, headers=HEADERS, json=data).status_code == 403
        assert not model.contexts
        assert database.reads == ["organization_members"] * 3
