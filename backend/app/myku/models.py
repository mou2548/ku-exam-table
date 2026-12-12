import re

from pydantic import BaseModel

SUBJECT_CODE_PATTERN = re.compile(r"^(\d{8})(?:-(\d+))?$")


class MyKUPayloadError(ValueError):
    pass


class ClassEntry(BaseModel):
    subject_code: str
    section_code: str
    section_type_en: str
    day_w: str
    time_from: str
    time_to: str
    room_name_en: str | None = None
    subject_name_en: str | None = None
    subject_name_th: str | None = None
    teacher_name: str | None = None

    @property
    def course_id(self):
        return self.split_subject_code()[0]

    @property
    def course_suffix(self):
        return self.split_subject_code()[1]

    @property
    def day(self):
        return self.day_w.strip()

    def split_subject_code(self):
        match = SUBJECT_CODE_PATTERN.match(self.subject_code.strip())
        if match is None:
            raise MyKUPayloadError("subject code is not 8 digits with an optional suffix")
        return match.group(1), match.group(2)


def parse_class_entries(payload):
    if not isinstance(payload, dict) or payload.get("code") != "success":
        raise MyKUPayloadError("MyKU did not report success")
    entries = []
    for period in payload.get("results") or []:
        if not isinstance(period, dict):
            raise MyKUPayloadError("a class period is not an object")
        for item in period.get("course") or []:
            try:
                entry = ClassEntry.model_validate(item)
                entry.split_subject_code()
            except ValueError:
                continue
            entries.append(entry)
    return entries
