"""Run this yourself to check that MyKU still accepts a password login.

From backend/:  .venv/bin/python scripts/try_login.py
It asks for your username and password in the terminal. The password is not echoed,
not written anywhere and not printed. Only the shape of the result is shown.
"""

import asyncio
import getpass
import os
import sys
from pathlib import Path

import httpx
from pydantic import SecretStr

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.myku.client import MyKUAuthError, MyKUError, fetch_class_schedule
from app.myku.login import DEFAULT_LOGIN_URL, login
from app.myku.models import MyKUPayloadError

ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"


def read_env_file():
    values = {}
    for line in ENV_FILE.read_text().splitlines():
        if "=" not in line or line.startswith("#"):
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"')
    return values


async def main():
    env = {**read_env_file(), **os.environ}
    app_key = SecretStr(env["MYKU_APP_KEY"])
    public_key = env["MYKU_PUBLIC_KEY"].replace("\\n", "\n")
    login_url = env.get("MYKU_LOGIN_URL", DEFAULT_LOGIN_URL)

    username = input("Nontri username (b63xxxxxxxx): ").strip()
    password = SecretStr(getpass.getpass("Password: "))

    async with httpx.AsyncClient() as client:
        try:
            result = await login(client, username, password, app_key, public_key, login_url)
        except MyKUAuthError:
            print("Login rejected: wrong password, or MyKU no longer accepts this login.")
            return
        except (MyKUError, MyKUPayloadError) as error:
            print(f"Login failed: {error}")
            return

        print("Login worked.")
        print(f"  student code length: {len(result.student_code)}")
        print(f"  campus code: {result.campus_code}")
        print(f"  access token length: {len(result.access_token.get_secret_value())}")
        print(f"  renew token length: {len(result.renew_token.get_secret_value())}")

        entries = await fetch_class_schedule(
            client, result.access_token, app_key, result.internal_student_id, 2569, 2
        )
        print(f"  class entries for 2569/2: {len(entries)}")


asyncio.run(main())
