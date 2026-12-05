import base64
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, ValidationError, ValidationInfo, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

FREE_MODELS = {"gemini-3.1-flash-lite"}
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True,
    )

    app_name: str = "Saints IA"
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.1-flash-lite"
    supabase_url: str | None = None
    supabase_publishable_key: SecretStr | None = None
    frontend_origin: str = "http://localhost:3000"
    saints_ai_gateway_secret: SecretStr | None = None
    ai_persistence_enabled: bool = False
    ai_personalization_enabled: bool = False
    saints_support_simulation: bool = False
    ai_max_input_chars: int = Field(default=8000, ge=100, le=8000)
    ai_max_output_tokens: int = Field(default=1024, ge=64, le=1024)
    ai_max_context_messages: int = Field(default=12, ge=0, le=12)
    ai_request_timeout_seconds: float = Field(default=30, gt=0, le=60)
    ai_max_requests_per_minute: int = Field(default=5, ge=1, le=5)
    ai_max_requests_per_day: int = Field(default=30, ge=1, le=30)
    ai_max_requests_per_month: int = Field(default=300, ge=1, le=900)
    ai_global_requests_per_minute: int = Field(default=10, ge=1, le=60)
    ai_global_requests_per_day: int = Field(default=60, ge=1, le=500)
    ai_global_requests_per_month: int = Field(default=1200, ge=1, le=15000)
    ai_max_concurrent: int = Field(default=2, ge=1, le=4)

    @field_validator("gemini_api_key", "saints_ai_gateway_secret", "supabase_publishable_key")
    @classmethod
    def normalize_secret(cls, value: SecretStr | None, info: ValidationInfo) -> SecretStr | None:
        raw = value.get_secret_value().strip() if value else ""
        if not raw:
            return None
        if info.field_name == "gemini_api_key" and raw == "SUA_NOVA_CHAVE":
            return None
        if info.field_name == "supabase_publishable_key" and not is_publishable_key(raw):
            raise ValueError("Use uma chave publicável ou anon do Supabase.")
        return SecretStr(raw)

    @field_validator("gemini_model")
    @classmethod
    def known_free_model(cls, value: str) -> str:
        if value not in FREE_MODELS:
            raise ValueError("Modelo fora da lista revisada da camada gratuita")
        return value

    @field_validator("supabase_url", "frontend_origin")
    @classmethod
    def validate_origin(cls, value: str | None, info: ValidationInfo) -> str | None:
        if not value:
            if info.field_name == "frontend_origin":
                raise ValueError("Configure a origem do frontend.")
            return None
        url = urlsplit(value)
        local = url.hostname in {"127.0.0.1", "localhost", "::1"}
        if (
            not url.hostname or url.username or url.password or url.query or url.fragment or url.port == 0
            or url.path not in {"", "/"} or (url.scheme != "https" and not (local and url.scheme == "http"))
        ):
            raise ValueError("Origem inválida")
        return value.rstrip("/")

    @property
    def ready(self) -> bool:
        return bool(
            self.gemini_api_key and self.gemini_api_key.get_secret_value()
            and self.supabase_url and self.supabase_publishable_key
            and self.saints_ai_gateway_secret and len(self.saints_ai_gateway_secret.get_secret_value()) >= 32
        )


def is_publishable_key(key: str) -> bool:
    if re.fullmatch(r"sb_publishable_[\w-]+", key, flags=re.ASCII):
        return True
    if not re.fullmatch(r"[\w-]+\.[\w-]+\.[\w-]+", key, flags=re.ASCII):
        return False
    payload = key.split(".")[1]
    try:
        decoded = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (ValueError, UnicodeError):
        return False
    return isinstance(decoded, dict) and decoded.get("role") == "anon"


def load_settings() -> Settings:
    try:
        return Settings()
    except (ValidationError, OSError, ValueError):
        raise RuntimeError("Configuração inválida. Revise o arquivo backend/.env usando backend/.env.example.") from None
