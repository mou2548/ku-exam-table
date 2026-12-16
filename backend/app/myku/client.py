from app.myku.models import parse_class_entries

BASE_URL = "https://my.ku.th/myku/api"
REQUEST_TIMEOUT_SECONDS = 20


class MyKUError(Exception):
    pass


class MyKUAuthError(MyKUError):
    pass


class MyKUServerError(MyKUError):
    pass


async def fetch_class_schedule(
    client, access_token, app_key, internal_student_id, academic_year, semester
):
    response = await client.get(
        f"{BASE_URL}/std-profile/getGroupCourse",
        params={
            "academicYear": academic_year,
            "semester": semester,
            "stdId": internal_student_id,
        },
        headers={
            "x-access-token": access_token.get_secret_value(),
            "app-key": app_key.get_secret_value(),
            "Content-Type": "application/json",
        },
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    if response.status_code in (401, 403):
        raise MyKUAuthError("MyKU rejected the token")
    if response.status_code >= 500:
        raise MyKUServerError(f"MyKU returned status {response.status_code}")
    if response.status_code != 200:
        raise MyKUError(f"MyKU returned status {response.status_code}")
    return parse_class_entries(response.json())
