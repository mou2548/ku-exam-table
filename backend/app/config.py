import os
from dataclasses import dataclass, field
from functools import lru_cache

from pydantic import SecretStr

from app.myku.login import DEFAULT_LOGIN_URL


@dataclass(frozen=True)
class Settings:
    login_enabled: bool
    myku_app_key: SecretStr
    myku_public_key: str
    myku_login_url: str
    academic_year: int
    semester: int
    token_secret: SecretStr = field(default_factory=lambda: SecretStr(""))
    owner_pepper: SecretStr = field(default_factory=lambda: SecretStr(""))

    @property
    def term(self):
        return f"{self.academic_year}/{self.semester}"

    @property
    def own_exams_ready(self):
        return bool(self.token_secret.get_secret_value() and self.owner_pepper.get_secret_value())


@lru_cache
def get_settings():
    academic_year, semester = os.environ.get("CURRENT_TERM", "2569/2").split("/")
    return Settings(
        login_enabled=os.environ.get("LOGIN_ENABLED", "false").lower() == "true",
        myku_app_key=SecretStr(os.environ.get("MYKU_APP_KEY", "")),
        myku_public_key=os.environ.get("MYKU_PUBLIC_KEY", "").replace("\\n", "\n"),
        myku_login_url=os.environ.get("MYKU_LOGIN_URL", DEFAULT_LOGIN_URL),
        academic_year=int(academic_year),
        semester=int(semester),
        token_secret=SecretStr(os.environ.get("TOKEN_SECRET", "")),
        owner_pepper=SecretStr(os.environ.get("OWNER_PEPPER", "")),
    )
