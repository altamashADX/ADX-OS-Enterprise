"""Centralised application configuration powered by pydantic-settings."""

from functools import lru_cache
from typing import Annotated, Any, Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

_PLACEHOLDER_SECRET_FRAGMENTS: tuple[str, ...] = (
    "replace",
    "change-me",
    "changeme",
    "placeholder",
    "example",
    "your-secret",
    "dev-secret",
)


def _is_weak_secret(secret: str) -> bool:
    lowered = secret.strip().lower()
    if len(secret.strip()) < 32:
        return True
    return any(fragment in lowered for fragment in _PLACEHOLDER_SECRET_FRAGMENTS)


class Settings(BaseSettings):
    """Environment-driven configuration for the ADX OS API service."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    PROJECT_NAME: str = "ADX OS API"
    SERVICE_NAME: str = "adx-os-api"
    API_VERSION: str = "0.4.0"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: Literal["development", "staging", "production"] = "development"
    DEBUG: bool = False
    ENABLE_API_DOCS: bool = True
    LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    LOG_FORMAT: Literal["json", "text"] = "json"
    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    # Database configuration (optional at import/startup until DB access)
    DATABASE_URL: str | None = None
    DB_ECHO: bool = False
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 10
    DB_POOL_PRE_PING: bool = True

    # Authentication & token security
    JWT_SECRET_KEY: str | None = None
    REFRESH_TOKEN_HMAC_SECRET: str | None = None
    JWT_ALGORITHM: Literal["HS256", "HS384", "HS512"] = "HS256"
    JWT_ISSUER: str = "adx-os-api"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=15, ge=1, le=1440)
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(default=14, ge=1, le=90)
    PASSWORD_MIN_LENGTH: int = Field(default=12, ge=10, le=128)
    LOGIN_RATE_LIMIT_MAX_ATTEMPTS: int = Field(default=5, ge=1, le=100)
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = Field(default=60, ge=1, le=3600)
    REFRESH_RATE_LIMIT_MAX_ATTEMPTS: int = Field(default=20, ge=1, le=500)
    REFRESH_RATE_LIMIT_WINDOW_SECONDS: int = Field(default=60, ge=1, le=3600)
    AUDIT_LOG_DEFAULT_LIMIT: int = Field(default=50, ge=1, le=200)
    AUDIT_LOG_MAX_LIMIT: int = Field(default=200, ge=1, le=500)
    OWNER_BOOTSTRAP_ENABLED: bool = False

    # Cookie & CSRF transport configuration
    COOKIE_DOMAIN: str | None = None
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    COOKIE_SECURE: bool = False
    ACCESS_COOKIE_NAME: str = "adx_access_token"
    REFRESH_COOKIE_NAME: str = "adx_refresh_token"
    CSRF_COOKIE_NAME: str = "adx_csrf_token"
    CSRF_HEADER_NAME: str = "X-CSRF-Token"

    # Public enquiry, invite origin & CMS configuration
    PUBLIC_WEB_ORIGIN: str = "http://127.0.0.1:3002"
    PUBLIC_ENQUIRY_ORG_CODE: str = "ADG"
    ENQUIRY_RATE_LIMIT_MAX_ATTEMPTS: int = Field(default=6, ge=1, le=100)
    ENQUIRY_RATE_LIMIT_WINDOW_SECONDS: int = Field(default=300, ge=10, le=3600)
    ENQUIRY_UPLOAD_DIR: str = "storage/enquiries"
    ENQUIRY_MAX_ATTACHMENT_BYTES: int = Field(default=5 * 1024 * 1024, ge=1024, le=25 * 1024 * 1024)
    SMTP_HOST: str | None = None
    SMTP_PORT: int = Field(default=587, ge=1, le=65535)
    SMTP_USERNAME: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_USE_TLS: bool = True
    ENQUIRY_NOTIFICATION_FROM: str | None = None
    ENQUIRY_NOTIFICATION_TO: str | None = None

    # Storage, integrations, and optional AI configuration
    DOCUMENTS_UPLOAD_DIR: str = "storage/documents"
    TALLY_ENDPOINT_URL: str | None = None
    ZOHO_CLIENT_ID: str | None = None
    CLICKUP_TEAM_ID: str | None = None
    WHATSAPP_PHONE_NUMBER_ID: str | None = None
    WHATSAPP_ACCESS_TOKEN: str | None = None
    STORAGE_S3_BUCKET: str | None = None
    STORAGE_S3_ENDPOINT: str | None = None
    STORAGE_S3_REGION: str = "auto"
    STORAGE_S3_ACCESS_KEY_ID: str | None = None
    STORAGE_S3_SECRET_ACCESS_KEY: str | None = None
    AI_PROVIDER_API_KEY: str | None = None
    AI_PROVIDER_BASE_URL: str = "https://api.openai.com/v1"
    AI_PROVIDER_MODEL: str = "adx-deterministic-v1"
    PLATFORM_ADMIN_EMAILS: Annotated[list[str], NoDecode] = []

    @field_validator(
        "DATABASE_URL",
        "JWT_SECRET_KEY",
        "REFRESH_TOKEN_HMAC_SECRET",
        "COOKIE_DOMAIN",
        "SMTP_HOST",
        "SMTP_USERNAME",
        "SMTP_PASSWORD",
        "ENQUIRY_NOTIFICATION_FROM",
        "ENQUIRY_NOTIFICATION_TO",
        "TALLY_ENDPOINT_URL",
        "ZOHO_CLIENT_ID",
        "CLICKUP_TEAM_ID",
        "WHATSAPP_PHONE_NUMBER_ID",
        "WHATSAPP_ACCESS_TOKEN",
        "STORAGE_S3_BUCKET",
        "STORAGE_S3_ENDPOINT",
        "STORAGE_S3_ACCESS_KEY_ID",
        "STORAGE_S3_SECRET_ACCESS_KEY",
        "AI_PROVIDER_API_KEY",
        mode="before",
    )
    @classmethod
    def normalize_optional_strings(cls, value: Any) -> str | None:
        """Treat blank optional string values as unset."""
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        raise ValueError("Configuration string value must be a string or null.")

    @field_validator("PLATFORM_ADMIN_EMAILS", mode="before")
    @classmethod
    def parse_platform_admin_emails(cls, value: Any) -> list[str]:
        if value is None or value == "":
            return []
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                import json

                parsed = json.loads(stripped)
                return [str(v).strip().lower() for v in parsed if str(v).strip()]
            return [v.strip().lower() for v in stripped.split(",") if v.strip()]
        if isinstance(value, list):
            return [str(v).strip().lower() for v in value if str(v).strip()]
        raise ValueError("PLATFORM_ADMIN_EMAILS must be a list or comma-separated string.")

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        """Support JSON-encoded or comma-separated origins; reject wildcards."""
        origins: list[str]
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                origins = []
            elif stripped.startswith("["):
                import json

                parsed = json.loads(stripped)
                if not isinstance(parsed, list):
                    raise ValueError("CORS_ORIGINS JSON must be a list.")
                origins = [str(origin).strip() for origin in parsed if str(origin).strip()]
            else:
                origins = [origin.strip() for origin in stripped.split(",") if origin.strip()]
        elif isinstance(value, list):
            origins = [str(origin).strip() for origin in value if str(origin).strip()]
        else:
            raise ValueError(
                "CORS_ORIGINS must be a list of origin strings or a comma-separated string."
            )

        if any(origin == "*" for origin in origins):
            raise ValueError(
                "Wildcard '*' is not permitted in CORS_ORIGINS for credentialed APIs."
            )
        return origins

    @model_validator(mode="after")
    def validate_security_invariants(self) -> "Settings":
        """Enforce cookie, pagination, and production security invariants."""
        if self.AUDIT_LOG_DEFAULT_LIMIT > self.AUDIT_LOG_MAX_LIMIT:
            raise ValueError(
                "AUDIT_LOG_DEFAULT_LIMIT must not exceed AUDIT_LOG_MAX_LIMIT."
            )
        if self.COOKIE_SAMESITE == "none" and not self.COOKIE_SECURE:
            raise ValueError(
                "COOKIE_SECURE must be True when COOKIE_SAMESITE is set to 'none'."
            )

        if self.ENVIRONMENT in {"staging", "production"}:
            if not self.JWT_SECRET_KEY or _is_weak_secret(self.JWT_SECRET_KEY):
                raise ValueError(
                    "JWT_SECRET_KEY must be a strong, non-placeholder secret (>= 32 chars) in staging/production."
                )
            if self.REFRESH_TOKEN_HMAC_SECRET and _is_weak_secret(
                self.REFRESH_TOKEN_HMAC_SECRET
            ):
                raise ValueError(
                    "REFRESH_TOKEN_HMAC_SECRET must be >= 32 chars and non-placeholder in staging/production."
                )
            if not self.COOKIE_SECURE:
                raise ValueError(
                    "COOKIE_SECURE must be True in staging and production."
                )
            if not self.CORS_ORIGINS:
                raise ValueError(
                    "CORS_ORIGINS must explicitly list allowed origins in staging/production."
                )

        if self.ENVIRONMENT == "production":
            if self.DEBUG:
                raise ValueError("DEBUG must be False in production.")
            if any(not origin.startswith("https://") for origin in self.CORS_ORIGINS):
                raise ValueError(
                    "All CORS_ORIGINS entries must use https:// in production."
                )

        return self


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
