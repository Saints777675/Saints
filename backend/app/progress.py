import asyncio
import time
from collections.abc import AsyncGenerator, Callable
from contextlib import aclosing, suppress
from dataclasses import dataclass, field
from uuid import UUID

from .contracts import ChatError


@dataclass
class TurnProgress:
    text: str = ""
    phase: str = "Preparando a conversa…"
    done: bool = False
    conversation_id: str | None = None
    error: dict | None = None
    expires: float = field(default_factory=lambda: time.monotonic() + 120)
    task: asyncio.Task | None = field(default=None, repr=False)

    def snapshot(self):
        return {"answer": self.text, "phase": self.phase, "done": self.done,
                "conversation_id": self.conversation_id, "error": self.error}


class ProgressiveTurns:
    def __init__(self):
        self.jobs: dict[tuple[UUID, UUID], TurnProgress] = {}

    def start(
        self, owner: UUID, key: UUID, events: Callable[[], AsyncGenerator],
        admit: Callable[[], None], release: Callable[[], None],
    ):
        for expired, job in list(self.jobs.items()):
            if job.task and job.task.done() and job.expires <= time.monotonic():
                del self.jobs[expired]
        if (owner, key) in self.jobs:
            raise ChatError("duplicate", "Esta mensagem já foi enviada.", 409)
        if len(self.jobs) >= 32 or sum(actor == owner for actor, _ in self.jobs) >= 8:
            raise ChatError("busy", "Aguarde alguns instantes e tente novamente.", 429)
        admit()
        job = self.jobs[owner, key] = TurnProgress()
        job.task = asyncio.create_task(self.collect((owner, key), job, events()))
        job.task.add_done_callback(lambda _: release())
        return job.snapshot()

    async def collect(self, identity: tuple[UUID, UUID], job: TurnProgress, events: AsyncGenerator):
        try:
            async with asyncio.timeout(75), aclosing(events):
                async for kind, payload in events:
                    if kind == "delta":
                        job.text += payload["text"]
                    elif kind == "status":
                        job.phase = payload["message"]
                    elif kind == "done":
                        job.conversation_id = payload["conversation_id"]
        except ChatError as error:
            job.error = error.payload()
        except TimeoutError:
            job.error = ChatError("timeout", "A Saints IA demorou demais. Tente novamente.", 504).payload()
        except Exception:
            job.error = ChatError("unavailable", "A Saints IA está temporariamente indisponível.").payload()
        finally:
            job.done = True
            job.expires = time.monotonic() + 90
            asyncio.get_running_loop().call_later(90, self.expire, identity, job.expires)

    def expire(self, identity: tuple[UUID, UUID], expires: float):
        job = self.jobs.get(identity)
        if job and job.expires == expires:
            self.jobs.pop(identity)

    def get(self, owner: UUID, key: UUID):
        job = self.jobs.get((owner, key))
        if job is None or job.expires <= time.monotonic():
            raise ChatError("not_found", "Esta resposta não está mais disponível.", 404)
        return job.snapshot()

    async def cancel(self, owner: UUID, key: UUID):
        job = self.jobs.get((owner, key))
        if job and job.task and not job.task.done():
            job.task.cancel()
            with suppress(asyncio.CancelledError):
                await job.task
            job.done = True
        if job:
            self.jobs.pop((owner, key), None)

    async def close(self):
        for owner, key in tuple(self.jobs):
            await self.cancel(owner, key)
