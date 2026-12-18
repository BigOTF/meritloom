from typing import Literal

from pydantic import EmailStr, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="MERITLOOM_", env_file=".env", hide_input_in_errors=True
    )
    environment: Literal["development", "test", "production"] = "development"
    groq_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    resend_key: SecretStr | None = None
    sender: str | None = None
    staging: bool = False
    staging_email: EmailStr | None = None
    staging_invite: SecretStr | None = None
    origin: str = "http://localhost:8000"
    database_url: SecretStr | None = None
    migration_url: SecretStr | None = None
    test_database_url: SecretStr | None = None
