from pydantic_settings import BaseSettings
import secrets


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://user:password@localhost:5432/crm_db"

    # Токены мессенджеров
    TELEGRAM_BOT_TOKEN: str = "your_telegram_bot_token"
    META_PAGE_ACCESS_TOKEN: str = "your_meta_page_access_token"
    META_VERIFY_TOKEN: str = "your_meta_verify_token"
    WHATSAPP_PHONE_NUMBER_ID: str = "your_whatsapp_phone_number_id"

    # Авторизация
    CREDENTIAL_KEY: str = ""
    AI_FALLBACK_URL: str = ""
    JWT_SECRET: str = secrets.token_urlsafe(48)
    TELEGRAM_WEBHOOK_SECRET: str = ""
    TELEGRAM_MANAGER_CHAT_ID: str = ""
    AI_BASE_URL: str = ""
    AI_API_KEY: str = ""
    AI_AUTO_ANALYSIS: bool = False
    AI_MODEL: str = ""
    JWT_TTL_DAYS: int = 30

    # OAuth
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    VK_CLIENT_ID: str = ""
    VK_CLIENT_SECRET: str = ""

    # Адрес фронтенда для возврата после OAuth (пусто = относительный "/")
    APP_URL: str = ""

    class Config:
        env_file = ".env"
        extra = "ignore"


    REGISTRATION_CODE: str = ""
    HOSTING_SECRET: str = ""
    RENDER_EXTERNAL_URL: str = ""

settings = Settings()
if settings.RENDER_EXTERNAL_URL:
    if not settings.REGISTRATION_CODE or not settings.HOSTING_SECRET:
        raise RuntimeError("Missing hosting secrets")
    settings.APP_URL=settings.RENDER_EXTERNAL_URL.rstrip("/")
if settings.HOSTING_SECRET:
    import base64, hashlib
    settings.CREDENTIAL_KEY=base64.urlsafe_b64encode(hashlib.sha256(settings.HOSTING_SECRET.encode()).digest()).decode()