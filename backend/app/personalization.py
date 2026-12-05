import re
import unicodedata
from dataclasses import dataclass, field

from .contracts import AssistantMode, AssistantProfile, ResponseEffort

PROMPT_VERSION = "saints-2"
MODES: dict[AssistantMode, str] = {
    "assistant": "Ajude com clareza e apresente o próximo passo quando ele for útil.",
    "focus": "Identifique a prioridade e organize a execução em etapas curtas.",
    "strategist": "Examine premissas, alternativas, consequências e próximos passos.",
    "creator": "Ofereça ideias variadas e exemplos adequados ao público e objetivo.",
    "analyst": "Distinga dados, hipóteses e inferências. Registre lacunas de evidência.",
    "executive": "Comece pela decisão, seguida dos riscos, responsáveis e próximos passos.",
}
TONES = {"natural": "Use tom natural.", "formal": "Use tom formal.", "direct": "Use tom direto."}
DETAIL = {
    "brief": "Seja breve.", "balanced": "Use o detalhe necessário.", "detailed": "Desenvolva a resposta.",
}


def thinking_level(effort: ResponseEffort, size: int) -> str:
    if effort == "auto":
        return "low" if size >= 1800 else "minimal"
    return {"fast": "minimal", "balanced": "low", "advanced": "medium"}[effort]


@dataclass(frozen=True)
class GenerationContext:
    profile: AssistantProfile = field(default_factory=AssistantProfile)
    mode: AssistantMode | None = None
    effort: ResponseEffort = "auto"
    agenda: str | None = None
    memories: tuple[str, ...] = ()
    crm_builder: bool = False
    simulation_profile: dict[str, str] | None = None

    def preferences(self) -> str:
        language = ""
        if self.profile.language != "auto":
            language = f"Idioma preferido: {self.profile.language}. Respeite um pedido explícito de outro idioma."
        return " ".join((
            MODES[self.mode or self.profile.mode], TONES[self.profile.tone], DETAIL[self.profile.detail], language,
        )).strip()


def relevant_memories(question: str, candidates: list[str]) -> tuple[str, ...]:
    def words(text: str) -> set[str]:
        normalized = unicodedata.normalize("NFKD", text.casefold())
        folded = "".join(char for char in normalized if not unicodedata.combining(char))
        common = {"para", "como", "quero", "sobre", "quando", "qual", "minha", "meus", "isso", "mais"}
        return set(re.findall(r"[^\W\d_]{4,}", folded)) - common

    terms = words(question)
    scored = [(len(terms & words(content)), content) for content in candidates]
    ranked = sorted(scored, key=lambda entry: entry[0], reverse=True)
    selected: list[str] = []
    remaining = 1000
    for score, content in ranked:
        if not score or len(selected) == 3:
            break
        if len(content) <= remaining and content not in selected:
            selected.append(content)
            remaining -= len(content)
    return tuple(selected)
