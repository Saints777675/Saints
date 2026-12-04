from pathlib import Path
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

FREE_MODELS = {"gemini-3.1-flash-lite"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env", env_file_encoding="utf-8", extra="ignore"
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

    @field_validator("gemini_model")
    @classmethod
    def known_free_model(cls, value: str) -> str:
        if value not in FREE_MODELS:
            raise ValueError("Modelo fora da lista revisada da camada gratuita")
        return value

    @field_validator("supabase_url", "frontend_origin")
    @classmethod
    def validate_origin(cls, value: str | None) -> str | None:
        if not value:
            return None
        url = urlsplit(value)
        local = url.hostname in {"127.0.0.1", "localhost", "::1"}
        if (
            not url.netloc or url.username or url.password or url.query or url.fragment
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
