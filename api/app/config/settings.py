from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="MERITLOOM_", env_file=".env", hide_input_in_errors=True
    )
    environment: Literal["development", "test", "production"] = "development"
