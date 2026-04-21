"""Pydantic settings loaded from .env."""

from __future__ import annotations

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Kept for backwards compat but unused when using the `claude -p` shell-out path.
    anthropic_api_key: str = Field(default="", alias="ANTHROPIC_API_KEY")
    llm_model: str = Field(default="claude-opus-4-7", alias="LLM_MODEL")
    # Hard-require the claude CLI (no API key path) by default.
    use_claude_cli: bool = Field(default=True, alias="USE_CLAUDE_CLI")

    db_path: Path = Field(
        default=Path("~/.applypilot-abdm/state.db"),
        alias="APPLYPILOT_DB_PATH",
    )
    output_dir: Path = Field(
        default=Path("./applications"),
        alias="APPLYPILOT_OUTPUT_DIR",
    )

    daily_application_limit: int = Field(default=30, alias="DAILY_APPLICATION_LIMIT")
    min_score_to_tailor: int = Field(default=75, alias="MIN_SCORE_TO_TAILOR")
    min_score_to_apply: int = Field(default=85, alias="MIN_SCORE_TO_APPLY")

    job_hunter_scripts_path: Path = Field(
        default=Path("~/.claude/skills/job-hunter/scripts"),
        alias="JOB_HUNTER_SCRIPTS_PATH",
    )

    def resolved_db_path(self) -> Path:
        return self.db_path.expanduser().resolve()

    def resolved_output_dir(self) -> Path:
        return self.output_dir.expanduser().resolve()

    def resolved_job_hunter_path(self) -> Path:
        return self.job_hunter_scripts_path.expanduser().resolve()


def load_settings() -> Settings:
    return Settings()
