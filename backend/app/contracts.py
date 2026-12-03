from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ConversationInput(Input):
    title: Title


class Preferences(Input):
    history_enabled: bool = False
    memory_enabled: bool = False


class AgendaSummary(Input):
    overdue: int = Field(ge=0, le=1000)
    today: int = Field(ge=0, le=1000)
    upcoming: int = Field(ge=0, le=1000)
    unscheduled: int = Field(ge=0, le=1000)


class ChatInput(Input):
    request_id: UUID
    conversation_id: UUID | None = None
    temporary: bool = False
    message: Text
    acknowledge_privacy: Literal[True]
    agenda: AgendaSummary | None = None


class ChatError(Exception):
    def __init__(self, code: str, message: str, status: int = 503):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status

    def payload(self) -> dict[str, str | int]:
        return {"code": self.code, "message": self.message, "status": self.status}
