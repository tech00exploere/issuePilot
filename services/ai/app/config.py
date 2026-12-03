from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../../.env", ".env"), extra="ignore")

    port: int = 8000
    database_url: str = "postgresql://issuepilot:issuepilot_dev_password@localhost:5432/issuepilot"
    redis_url: str = "redis://localhost:6379"
    ai_service_secret: str = "dev_ai_internal_secret_change_me"
    gemini_api_key: str = ""
    gemini_chat_model: str = "gemini-2.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dimensions: int = 768
    max_index_files: int = 600
    max_file_bytes: int = 180_000


@lru_cache
def get_settings() -> Settings:
    return Settings()
