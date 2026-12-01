"""Manual check: with the API running, run `.venv/bin/python scripts/try_exams.py`."""

import getpass

import httpx

API_URL = "http://localhost:8000/api/exams"


def main():
    username = input("Nontri username (b63xxxxxxxx): ").strip()
    password = getpass.getpass("Password: ")
    response = httpx.post(API_URL, json={"username": username, "password": password}, timeout=30)
    if response.status_code != 200:
        print(f"HTTP {response.status_code}: {response.text}")
        return
    body = response.json()
    print(f"term {body['term']}, documents used: {len(body['documents'])}")
    for document in body["documents"]:
        print(
            f"  {document['exam_type']} from {document['publisher']} (draft: {document['is_draft']})"
        )
    for exam in body["exams"]:
        flag = "  CHECK AGAIN" if exam["check_again"] else ""
        print(
            f"{exam['exam_type']:8} {exam['exam_date']} {exam['start_time'][:5]}-"
            f"{exam['end_time'][:5]}  {exam['course_id']}  sec {exam['section_code']}  "
            f"{exam['room'] or 'no room listed'}{flag}"
        )
    for item in body["missing"]:
        reason = "check with the instructor" if item["needs_check"] else "no exam found"
        print(f"{item['exam_type']:8} {item['course_id']}  {reason}")


if __name__ == "__main__":
    main()
