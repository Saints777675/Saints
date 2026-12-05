import time
from dataclasses import dataclass, field
from uuid import UUID

import httpx
from supabase_auth import AsyncGoTrueClient
from supabase_auth.errors import AuthError

from .config import Settings
from .contracts import AnswerFeedback, AssistantProfile, ChatError, MemoryInput, Preferences


@dataclass(frozen=True)
class Actor:
    id: UUID
    token: str = field(repr=False)


def unauthorized() -> ChatError:
    return ChatError("unauthenticated", "Entre na Saints para continuar.", 401)


class SupabaseAuth:
    def __init__(self, http: httpx.AsyncClient, settings: Settings):
        if not settings.supabase_url or not settings.supabase_publishable_key:
            raise ValueError("Faltam as configurações do Supabase")
        self.issuer = settings.supabase_url + "/auth/v1"
        self.client = AsyncGoTrueClient(
            url=self.issuer,
            headers={"apikey": settings.supabase_publishable_key.get_secret_value()},
            auto_refresh_token=False,
            persist_session=False,
            http_client=http,
        )

    async def verify(self, token: str) -> Actor:
        try:
            verified = await self.client.get_claims(token)
            if not verified:
                raise unauthorized()
            claims = verified["claims"]
            audience = claims.get("aud")
            if (
                claims.get("iss") != self.issuer
                or not (audience == "authenticated" or isinstance(audience, list) and "authenticated" in audience)
                or claims.get("role") != "authenticated"
                or claims.get("is_anonymous") is True
                or int(claims["exp"]) <= time.time()
            ):
                raise unauthorized()
            return Actor(UUID(claims["sub"]), token)
        except AuthError as error:
            if (getattr(error, "status", 0) or 0) >= 500:
                raise ChatError("auth_unavailable", "O acesso à Saints está temporariamente indisponível.") from None
            raise unauthorized() from None
        except httpx.HTTPError:
            raise ChatError("auth_unavailable", "O acesso à Saints está temporariamente indisponível.") from None
        except (KeyError, TypeError, ValueError):
            raise unauthorized() from None


class ConversationStore:
    def __init__(self, http: httpx.AsyncClient, settings: Settings, actor: Actor):
        self.http = http
        self.url = f"{settings.supabase_url}/rest/v1/"
        if not settings.supabase_publishable_key:
            raise ValueError("A configuração do Supabase está indisponível")
        self.headers = {
            "apikey": settings.supabase_publishable_key.get_secret_value(),
            "Authorization": f"Bearer {actor.token}",
        }
        self.actor = actor
        self.personalization = settings.ai_personalization_enabled

    async def call(self, method, path, *, params=None, body=None, prefer=None):
        headers = self.headers if prefer is None else {**self.headers, "Prefer": prefer}
        try:
            response = await self.http.request(method, self.url + path, params=params, json=body, headers=headers)
            if response.status_code == 401:
                raise unauthorized()
            if response.status_code == 403:
                raise ChatError("forbidden", "Você não tem permissão para esta ação.", 403)
            if response.status_code == 409:
                raise ChatError("conflict", "O registro mudou. Atualize e tente novamente.", 409)
            response.raise_for_status()
            return response.json() if response.content else None
        except (httpx.HTTPError, ValueError):
            raise ChatError("history_unavailable", "O histórico está temporariamente indisponível.") from None

    async def preferences(self, initialize=False) -> Preferences:
        rows = await self.call("GET", "ai_preferences", params={"select": "history_enabled,memory_enabled"})
        if rows:
            return Preferences.model_validate(rows[0])
        defaults = Preferences(history_enabled=True)
        if initialize:
            await self.call("POST", "ai_preferences", params={"on_conflict": "user_id"}, body=defaults.model_dump(),
                            prefer="resolution=ignore-duplicates")
            return await self.preferences()
        return defaults

    async def set_preferences(self, preferences: Preferences) -> Preferences:
        values = preferences.model_dump()
        params = {"user_id": f"eq.{self.actor.id}"}
        rows = await self.call("PATCH", "ai_preferences", params=params, body=values, prefer="return=representation")
        if not rows:
            try:
                await self.call("POST", "ai_preferences", body=values)
            except ChatError as error:
                if error.code != "conflict":
                    raise
                await self.call("PATCH", "ai_preferences", params=params, body=values)
        return preferences

    async def profile(self) -> AssistantProfile:
        rows = await self.call("GET", "ai_profiles", params={
            "user_id": f"eq.{self.actor.id}", "select": "mode,language,tone,detail,memory_enabled",
        })
        return AssistantProfile.model_validate(rows[0]) if rows else AssistantProfile()

    async def set_profile(self, profile: AssistantProfile) -> AssistantProfile:
        values = profile.model_dump()
        await self.call("POST", "ai_profiles", params={"on_conflict": "user_id"}, body=values,
                        prefer="resolution=merge-duplicates")
        return profile

    async def list_memories(self, page: int) -> dict:
        rows = await self.call("GET", "ai_memories", params={
            "user_id": f"eq.{self.actor.id}", "select": "id,project_id,category,content,created_at",
            "order": "created_at.desc,id", "limit": "21", "offset": str((page - 1) * 20),
        })
        return {"items": rows[:20], "has_more": len(rows) > 20}

    async def memory_candidates(self, project: str | None) -> list[dict]:
        params = {
            "select": "content", "user_id": f"eq.{self.actor.id}",
            "order": "created_at.desc,id", "limit": "100",
        }
        if project is None:
            params["project_id"] = "is.null"
        else:
            params["or"] = f"(project_id.is.null,project_id.eq.{UUID(project)})"
        return await self.call("GET", "ai_memories", params=params)

    async def create_memory(self, data: MemoryInput) -> dict:
        rows = await self.call("POST", "ai_memories", body=data.model_dump(mode="json"),
                               prefer="return=representation")
        return rows[0]

    async def change_memory(self, memory_id: UUID, content: str | None = None) -> dict:
        rows = await self.call("DELETE" if content is None else "PATCH", "ai_memories", params={
            "user_id": f"eq.{self.actor.id}", "id": f"eq.{memory_id}",
        }, body={"content": content} if content is not None else None, prefer="return=representation")
        if not rows:
            raise ChatError("not_found", "Esta memória está indisponível.", 404)
        return rows[0]

    async def list_conversations(self, page: int, search: str | None = None, archived: bool = False) -> dict:
        params = {
            "select": "id,title,updated_at,project_id", "order": "updated_at.desc,id", "limit": "21",
            "offset": str((page - 1) * 20),
        }
        if search:
            pattern = search.translate(str.maketrans({ch: "\\" + ch for ch in "\\%_*"}))
            params["title"] = f"ilike.%{pattern}%"
        if self.personalization:
            params["select"] += ",favorite,archived"
            params["order"] = "favorite.desc," + params["order"]
            params["archived"] = "eq.true" if archived else "eq.false"
        elif archived:
            return {"items": [], "has_more": False}
        rows = await self.call("GET", "ai_conversations", params=params)
        return {"items": rows[:20], "has_more": len(rows) > 20}

    async def conversation(self, conversation_id: UUID, method="GET", updates=None) -> dict:
        rows = await self.call(
            method, "ai_conversations",
            params={"id": f"eq.{conversation_id}", "select": "id,title,updated_at,project_id"},
            body=updates,
            prefer="return=representation" if method != "GET" else None,
        )
        if not rows:
            raise ChatError("not_found", "Esta conversa está indisponível.", 404)
        return rows[0]

    async def create(self, title: str) -> dict:
        rows = await self.call(
            "POST", "ai_conversations", params={"select": "id,title,updated_at"},
            body={"title": title}, prefer="return=representation",
        )
        return rows[0]

    async def messages(self, conversation_id: UUID, limit: int, offset: int = 0) -> list[dict]:
        rows = await self.call("GET", "ai_messages", params={
            "select": "id,turn_id,role,content,created_at", "conversation_id": f"eq.{conversation_id}",
            "order": "created_at.desc,role.asc,id.desc", "limit": str(limit), "offset": str(offset),
        })
        return rows[::-1]

    async def answer_ratings(self, conversation_id: UUID, turns: list[dict]) -> dict:
        keys = [row["turn_id"] for row in turns if row["role"] == "assistant"]
        if not self.personalization or not keys:
            return {}
        filters = {
            "conversation_id": f"eq.{conversation_id}", "user_id": f"eq.{self.actor.id}",
            "turn_id": "in.(" + ",".join(keys) + ")", "select": "turn_id,useful",
        }
        rows = await self.call("GET", "ai_feedback", params=filters)
        return {row["turn_id"]: row["useful"] for row in rows}

    async def rate_answer(self, conversation_id: UUID, data: AnswerFeedback):
        params = {"conversation_id": f"eq.{conversation_id}", "turn_id": f"eq.{data.turn_id}"}
        answers = await self.call("GET", "ai_messages", params={**params, "role": "eq.assistant", "select": "id"})
        if not answers:
            raise ChatError("not_found", "Esta resposta está indisponível.", 404)
        body = {"conversation_id": str(conversation_id), **data.model_dump(mode="json")}
        rows = await self.call("PATCH", "ai_feedback", params=params,
                               body={"useful": data.useful}, prefer="return=representation")
        if not rows:
            try:
                await self.call("POST", "ai_feedback", body=body)
            except ChatError as error:
                if error.code != "conflict":
                    raise
                await self.call("PATCH", "ai_feedback", params=params, body={"useful": data.useful})

    async def reserve(self, request_id: UUID) -> str:
        return await self.call("POST", "rpc/reserve_ai_request", body={"request_id": str(request_id)})

    async def append(self, conversation_id: UUID, request_id: UUID, question: str, answer: str) -> None:
        await self.call("POST", "ai_messages", body=[
            {"conversation_id": str(conversation_id), "turn_id": str(request_id), "role": role, "content": text}
            for role, text in (("user", question), ("assistant", answer))
        ])
