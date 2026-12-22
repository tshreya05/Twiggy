"""Application settings, read from environment variables or the repo's .env file."""

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_URL = f"sqlite:///{(REPO_ROOT / 'twiggy_dev.db').as_posix()}"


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
    jwt_secret: str = Field(default="dev-only-insecure-secret-change-me", validation_alias="JWT_SECRET")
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
