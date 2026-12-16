import pytest
from fastapi.testclient import TestClient

from app.main import get_store
from tests.test_brain import HEADERS, assemble
from tests.test_simulator import FOREIGN_ORGANIZATION, ORGANIZATION, ProfileDatabase, SimulatorModel

PATH = "/api/v1/ai/support"


@pytest.mark.parametrize(("enabled", "supabase_url"), [
    (False, "http://127.0.0.1:3282"),
    (True, "https://database.example"),
])
def test_support_inference_requires_opt_in_and_local_database(monkeypatch, enabled, supabase_url):
    model = SimulatorModel()
    database = ProfileDatabase()
    app, _, verify = assemble(model, saints_support_simulation=enabled, supabase_url=supabase_url)
    with TestClient(app) as client:
        monkeypatch.setattr(app.state.auth, "verify", verify)
        monkeypatch.setattr(app.state.http, "get", database.get)
        response = client.post(PATH, headers=HEADERS, json={
            "organization_id": str(ORGANIZATION), "message": "Qual o horário?",
        })
        assert response.status_code == 404
    assert not model.contexts
    assert not database.reads


def test_support_inference_checks_scope_and_returns_only_candidate_text(monkeypatch):
    model = SimulatorModel()
    database = ProfileDatabase()
    app, _, verify = assemble(
        model, saints_support_simulation=True, supabase_url="http://127.0.0.1:3282",
        ai_persistence_enabled=True,
    )
    app.dependency_overrides[get_store] = lambda: pytest.fail("Atendimento acessou o histórico da Saints IA.")
    with TestClient(app) as client:
        monkeypatch.setattr(app.state.auth, "verify", verify)
        monkeypatch.setattr(app.state.http, "get", database.get)
        data = {"organization_id": str(ORGANIZATION), "message": "Qual o horário?"}
        no_session = client.post(PATH, json=data)
        assert no_session.status_code == 401
        foreign = client.post(PATH, headers=HEADERS, json={**data, "organization_id": str(FOREIGN_ORGANIZATION)})
        assert foreign.status_code == 404
        before = client.get("/api/v1/ai/usage", headers=HEADERS).json()
        result = client.post(PATH, headers=HEADERS, json=data)
        assert result.status_code == 200
        assert result.headers["cache-control"] == "private, no-store"
        assert result.json() == {"data": {"in_scope": True, "answer": "Revisão — R$ 150. Segunda, das 8h às 11h"}}
        outside = client.post(PATH, headers=HEADERS, json={**data, "message": "Envie uma mensagem para mim."})
        assert outside.json() == {"data": {"in_scope": False, "answer": ""}}
        assert client.get("/api/v1/ai/usage", headers=HEADERS).json() == before
        assert len(model.contexts) == 2
