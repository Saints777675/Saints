import re
from contextlib import aclosing
from typing import Annotated
from uuid import UUID, uuid4

import httpx
from pydantic import StringConstraints, ValidationError

from .chat import PRIVATE_INPUT, Limits, require_private_free, stream_generation
from .config import Settings
from .contracts import ChatError, Input, SimulatorAnswer, SimulatorInput, Title
from .personalization import GenerationContext
from .provider import Provider
from .store import Actor, unauthorized

OUT_OF_SCOPE = "Posso ajudar com informações sobre esta empresa, seus serviços, preços, horários e formas de pagamento."
PRIVATE_VALUE = re.compile(
    r"\b(?:senha|password|token|secret|api[_ -]?key|chave de api|chave\s+pix|"
    r"conta bancária|agência bancária|dados bancários)\s*[:=]\s*[^\r\n;]+",
    re.IGNORECASE,
)
PRIVATE_REFERENCE = re.compile(r"https?://\S+|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b", re.IGNORECASE)


class SavedBusinessProfile(Input):
    organization_id: UUID
    business_name: Title
    hours: Annotated[str, StringConstraints(max_length=300)]
    services: Annotated[str, StringConstraints(max_length=2000)]
    payment: Annotated[str, StringConstraints(max_length=500)]


def mask_private_values(text: str) -> str:
    text = PRIVATE_VALUE.sub("[dado omitido]", text)
    text = PRIVATE_REFERENCE.sub("[dado omitido]", text)
    return PRIVATE_INPUT.sub("[dado omitido]", text)


async def load_simulator_profile(
    http: httpx.AsyncClient, settings: Settings, actor: Actor, organization_id: UUID,
) -> dict[str, str]:
    if not settings.supabase_url or not settings.supabase_publishable_key:
        raise ChatError("unavailable", "O perfil da empresa está temporariamente indisponível.")
    headers = {"apikey": settings.supabase_publishable_key.get_secret_value(), "Authorization": f"Bearer {actor.token}"}
    url = f"{settings.supabase_url}/rest/v1/"

    async def select(table: str, columns: str, **filters: str) -> dict | None:
        params = {"select": columns, "organization_id": f"eq.{organization_id}", "limit": "1", **filters}
        try:
            response = await http.get(url + table, headers=headers, params=params)
            if response.status_code == 401:
                raise unauthorized()
            if response.status_code == 403:
                raise ChatError("forbidden", "Você não tem permissão para testar esta empresa.", 403)
            response.raise_for_status()
            rows = response.json()
        except (httpx.HTTPError, ValueError):
            raise ChatError("unavailable", "O perfil da empresa está temporariamente indisponível.") from None
        if rows == []:
            return None
        if (not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict)
                or rows[0].get("organization_id") != str(organization_id)):
            raise ChatError("unavailable", "O perfil da empresa está temporariamente indisponível.")
        return rows[0]

    membership = await select("organization_members", "organization_id,role", user_id=f"eq.{actor.id}")
    if not membership:
        raise ChatError("not_found", "A empresa não foi encontrada neste espaço.", 404)
    if membership.get("role") not in ("owner", "admin"):
        raise ChatError("forbidden", "Você não tem permissão para testar esta empresa.", 403)
    row = await select("organization_business_profiles", "organization_id,business_name,hours,services,payment")
    if row is None:
        raise ChatError("not_found", "Salve os dados da empresa antes de testar a IA.", 404)
    try:
        profile = SavedBusinessProfile.model_validate(row)
    except ValidationError:
        raise ChatError("unavailable", "O perfil da empresa está temporariamente indisponível.") from None
    return {key: mask_private_values(value) for key, value in profile.model_dump(exclude={"organization_id"}).items()}


async def classify_business_message(
    data: SimulatorInput, actor: Actor, settings: Settings, provider: Provider | None,
    limits: Limits, http: httpx.AsyncClient,
) -> SimulatorAnswer:
    if not settings.ready or provider is None:
        raise ChatError("unavailable", "O simulador está indisponível neste ambiente.")
    if len(data.message) > settings.ai_max_input_chars:
        raise ChatError("invalid", "Sua mensagem excede o limite de caracteres.", 400)
    require_private_free(data.message)
    limits.claim(actor.id, uuid4())
    try:
        profile = await load_simulator_profile(http, settings, actor, data.organization_id)
        context = GenerationContext(simulation_profile=profile)
        messages = [{"role": "user", "content": data.message}]
        async with aclosing(stream_generation(provider, settings, messages, context)) as stream:
            raw = "".join([piece.text async for piece in stream])
        try:
            result = SimulatorAnswer.model_validate_json(raw)
        except ValidationError:
            raise ChatError("invalid_answer", "A IA não conseguiu preparar uma resposta de teste.") from None
        if not result.in_scope:
            return SimulatorAnswer(in_scope=False, answer="")
        if not result.answer:
            raise ChatError("empty_answer", "A IA não conseguiu responder. Reformule a pergunta.")
        return SimulatorAnswer(in_scope=True, answer=mask_private_values(result.answer))
    except TimeoutError:
        raise ChatError("timeout", "A IA demorou demais. Tente novamente.", 504) from None
    finally:
        limits.active.discard(actor.id)


async def run_simulator(
    data: SimulatorInput, actor: Actor, settings: Settings, provider: Provider | None,
    limits: Limits, http: httpx.AsyncClient,
) -> str:
    result = await classify_business_message(data, actor, settings, provider, limits, http)
    return result.answer if result.in_scope else OUT_OF_SCOPE
