import re
from dataclasses import dataclass

import pdfplumber

from app.ingest.parser.thai import base_letters

SEMESTERS = {
    base_letters("ภาคต้น"): 1,
    base_letters("ภาคปลาย"): 2,
    base_letters("ภาคฤดูร้อน"): 3,
}
CAMPUSES = {base_letters("บางเขน"): "bangkhen"}
YEAR_PATTERN = re.compile(base_letters("ปีการศึกษา") + r"\s*(\d{4})")
DRAFT_PATTERN = re.compile(r"\(\s*" + base_letters("ร่าง") + r"\s*\)")


@dataclass
class DocumentFacts:
    term: str | None
    exam_type: str | None
    campus: str | None
    is_draft: bool


def read_document_facts(path):
    with pdfplumber.open(path) as pdf:
        text = base_letters(pdf.pages[0].extract_text() or "")
    return DocumentFacts(
        term=read_term(text),
        exam_type=read_exam_type(text),
        campus=next((code for name, code in CAMPUSES.items() if name in text), None),
        is_draft=DRAFT_PATTERN.search(text) is not None,
    )


def read_term(text):
    year = YEAR_PATTERN.search(text)
    semesters = {number for name, number in SEMESTERS.items() if name in text}
    if year is None or len(semesters) != 1:
        return None
    return f"{year.group(1)}/{semesters.pop()}"


def read_exam_type(text):
    is_midterm = base_letters("กลางภาค") in text
    is_final = base_letters("สอบไล่") in text
    if is_midterm == is_final:
        return None
    return "midterm" if is_midterm else "final"
