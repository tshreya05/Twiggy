"""Application settings, read from environment variables or the repo's .env file."""

import logging
import os
from collections.abc import Mapping
from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_URL = f"sqlite:///{(REPO_ROOT / 'twiggy_dev.db').as_posix()}"

DEFAULT_JWT_SECRET = "dev-only-insecure-secret-change-me"
# Readable in this public repository, so anyone could sign a login with them.
PUBLIC_SECRETS = (DEFAULT_JWT_SECRET, "change-me-to-a-long-random-string")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(
        default="",
        validation_alias=AliasChoices("DATABASE_URL", "NEON_DATABASE_URL", "POSTGRES_URL"),
    )
    jwt_secret: str = Field(default=DEFAULT_JWT_SECRET, validation_alias="JWT_SECRET")
    jwt_ttl_hours: int = 24 * 7
    gemini_api_key: str = Field(default="", validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_KEY"))
    gemini_model: str = Field(default="gemini-3.5-flash-lite", validation_alias="GEMINI_MODEL")
    # Speech to text for the message box. Empty: the web app shows no microphone.
    sarvam_api_key: str = Field(default="", validation_alias="SARVAM_API_KEY")
    public_base_url: str = Field(default="http://localhost:8000",
                                 validation_alias=AliasChoices("PUBLIC_BASE_URL", "RENDER_EXTERNAL_URL"))
    # Comma-separated web origins allowed to call the REST API (the deployed web URL goes here too).
    cors_origins: str = Field(default="http://localhost:3000,http://localhost:3001", validation_alias="CORS_ORIGINS")

    # Business rules (single source of truth)
    high_value_threshold_inr: int = 2000
    confirmation_ttl_seconds: int = 300
    # Simulated order progress: seconds per status step (PLACED -> ... -> DELIVERED is 4 steps).
    order_step_seconds: int = Field(default=20, validation_alias="ORDER_STEP_SECONDS")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url.strip()
        if not url:
            return DEFAULT_SQLITE_URL
        # Neon gives postgres:// or postgresql:// ; SQLAlchemy needs the psycopg3 driver name.
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()


def check_jwt_secret(settings: Settings, env: Mapping[str, str] = os.environ) -> None:
    """Refuse to start a deployed server (Vercel, Render) whose login secret is missing or public. Local
    development only gets a warning."""
    secret = settings.jwt_secret.strip()
    if secret and secret not in PUBLIC_SECRETS:
        return
    message = "JWT_SECRET is missing or is the example value, so anyone could forge a login. Set a long random string."
    if env.get("VERCEL") or env.get("RENDER"):
        raise RuntimeError(message)
    logging.getLogger("twiggy.config").warning(message)
