import asyncio
import json
import os
from collections.abc import AsyncIterator
from uuid import UUID

from app.main import Authenticated, create_app, get_store
from app.provider import Piece
from tests.test_brain import GATEWAY, MemoryHistory, settings


class BrowserModel:
    async def stream(self, messages, context) -> AsyncIterator[Piece]:
        message = messages[-1]["content"]
        if context.simulation_profile is not None:
            if message.startswith(("Crie um card no CRM", "Qual é a capital")):
                yield Piece(json.dumps({"in_scope": False, "answer": ""}))
                return
            profile = context.simulation_profile
            yield Piece(json.dumps({
                "in_scope": True,
                "answer": f"{profile['services']}. Horário de atendimento: {profile['hours']}.",
            }))
            return
        if message.startswith("Responda somente com SAINTS-OK-"):
            yield Piece(message.removeprefix("Responda somente com "))
            return
        yield Piece("**Fases da Lua**")
        await asyncio.sleep(0.7)
        yield Piece("\n\nVemos partes diferentes da metade iluminada da Lua à medida que ela orbita a Terra.")


app = create_app(settings(
    supabase_url=f"http://127.0.0.1:{os.getenv('SAINTS_FIXTURE_SUPABASE_PORT', '3182')}",
    frontend_origin=f"http://127.0.0.1:{os.getenv('SAINTS_FIXTURE_SITE_PORT', '3183')}",
    saints_support_simulation=os.getenv("SAINTS_SUPPORT_SIMULATION") == "1",
    saints_ai_gateway_secret=GATEWAY, ai_persistence_enabled=os.getenv("SAINTS_AI_TEST_TEMPORARY") != "1",
    ai_personalization_enabled=True,
), BrowserModel())
histories: dict[UUID, MemoryHistory] = {}


def store(actor: Authenticated):
    if actor.id not in histories:
        histories[actor.id] = MemoryHistory()
    return histories[actor.id]


app.dependency_overrides[get_store] = store
