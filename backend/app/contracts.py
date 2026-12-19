from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ConversationInput(Input):
    title: Title


class ConversationEdit(Input):
    title: Title | None = None
    favorite: bool | None = None
    archived: bool | None = None


class AnswerFeedback(Input):
    turn_id: UUID
    useful: bool


class Preferences(Input):
    history_enabled: bool = False
    memory_enabled: bool = False


AssistantMode = Literal["assistant", "focus", "strategist", "creator", "analyst", "executive"]
ResponseEffort = Literal["auto", "fast", "balanced", "advanced"]
MemoryText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class AssistantProfile(Input):
    mode: AssistantMode = "assistant"
    language: Literal["auto", "pt-BR", "en", "es"] = "auto"
    tone: Literal["natural", "formal", "direct"] = "natural"
    detail: Literal["brief", "balanced", "detailed"] = "balanced"
    memory_enabled: bool = False


class MemoryEdit(Input):
    content: MemoryText


class MemoryInput(MemoryEdit):
    category: Literal["preference", "objective", "procedure", "project"]
    project_id: UUID | None = None


class AgendaSummary(Input):
    overdue: int = Field(ge=0, le=1000)
    today: int = Field(ge=0, le=1000)
    upcoming: int = Field(ge=0, le=1000)
    unscheduled: int = Field(ge=0, le=1000)


WorkspaceModuleLabel = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class WorkspaceContext(Input):
    organization_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    segment: Literal["estetica_automotiva", "geral"] = "geral"
    role_label: WorkspaceModuleLabel = "Membro"
    screen: WorkspaceModuleLabel = "assistant"
    available_modules: list[WorkspaceModuleLabel] = Field(default_factory=list, max_length=10)


class ChatInput(Input):
    request_id: UUID
    conversation_id: UUID | None = None
    temporary: bool = False
    mode: AssistantMode | None = None
    effort: ResponseEffort = "auto"
    message: Text
    acknowledge_privacy: Literal[True]
    agenda: AgendaSummary | None = None
    workspace_context: WorkspaceContext | None = None


class SimulatorInput(Input):
    organization_id: UUID
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class SimulatorAnswer(Input):
    in_scope: bool
    answer: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class CrmBuilderInput(Input):
    request_id: UUID
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=400)]
    acknowledge_privacy: Literal[True]


CrmLabel = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class CrmBuilderPlan(Input):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    segment: CrmLabel
    goal: Annotated[str, StringConstraints(strip_whitespace=True, max_length=140)]
    fields: list[CrmLabel] = Field(min_length=1, max_length=8)
    stages: list[CrmLabel] = Field(min_length=1, max_length=8)
    tags: list[CrmLabel] = Field(max_length=8)
    views: list[Literal["Kanban", "Tabela", "Lista"]] = Field(min_length=1, max_length=3)
    templates: list[CrmLabel] = Field(min_length=1, max_length=6)
    automations: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]] = Field(max_length=4)


class ChatError(Exception):
    def __init__(self, code: str, message: str, status: int = 503):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status

    def payload(self) -> dict[str, str | int]:
        return {"code": self.code, "message": self.message, "status": self.status}
