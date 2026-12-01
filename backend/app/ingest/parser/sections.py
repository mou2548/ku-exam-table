import re
from dataclasses import dataclass

from app.ingest.parser.thai import base_letters

ID_MARKER = "รหส"
CURRICULUM_MARKER = "หลกสตร"
CONJUNCTION = "และ"
YEAR_LENGTH = 2
MIN_ID_LENGTH = 8

TOKEN_PATTERN = re.compile(
    r"(?P<number>\d+)|(?P<word>[^\d\s,()\-–]+)|(?P<comma>,)|(?P<dash>[-–])"
    r"|(?P<open>\()|(?P<close>\))"
)


class CellError(ValueError):
    pass


@dataclass
class SectionPiece:
    sections: list[int]
    id_years: list[str]
    id_from: str | None
    id_to: str | None
    course_suffix: str | None = None


@dataclass
class Token:
    kind: str
    text: str


def tokenize(text):
    return [Token(match.lastgroup, match.group()) for match in TOKEN_PATTERN.finditer(text)]


def is_conjunction(token):
    return token is not None and token.kind == "word" and base_letters(token.text) == CONJUNCTION


class CellParser:
    def __init__(self, text):
        self.tokens = tokenize(text)
        self.position = 0

    def peek(self, offset=0):
        index = self.position + offset
        return self.tokens[index] if index < len(self.tokens) else None

    def starts_clause(self, offset=0):
        number = self.peek(offset)
        word = self.peek(offset + 1)
        return (
            number is not None
            and number.kind == "number"
            and word is not None
            and word.kind == "word"
            and base_letters(word.text) == ID_MARKER
        )

    def comma_continues_clause(self):
        following = self.peek(1)
        return (
            following is not None
            and following.kind == "number"
            and len(following.text) == YEAR_LENGTH
            and not self.starts_clause(1)
        )

    def parse(self):
        pieces = []
        plain = []
        while self.peek() is not None:
            token = self.peek()
            if token.kind in ("comma", "close") or is_conjunction(token):
                self.position += 1
            elif token.kind == "open":
                self.position += 1
                if self.group_has_curriculum():
                    pieces += self.flush(plain) + [self.parse_curriculum_group()]
                else:
                    pieces += self.flush(plain) + self.parse_clauses(inside=True)
            elif token.kind == "number" and self.starts_clause():
                pieces += self.flush(plain) + self.parse_clauses(inside=False)
            elif token.kind == "number":
                plain.append(int(token.text))
                self.position += 1
            else:
                raise CellError(f"unexpected text {token.text!r}")
        return pieces + self.flush(plain)

    def group_has_curriculum(self):
        offset = 0
        while self.peek(offset) is not None and self.peek(offset).kind != "close":
            token = self.peek(offset)
            if token.kind == "word" and base_letters(token.text) == CURRICULUM_MARKER:
                return True
            offset += 1
        return False

    def parse_curriculum_group(self):
        sections = []
        while self.peek() is not None and self.peek().kind != "close":
            token = self.peek()
            if token.kind == "number":
                sections.append(int(token.text))
            elif token.kind == "word" and base_letters(token.text) == CURRICULUM_MARKER:
                break
            elif token.kind != "comma" and not is_conjunction(token):
                raise CellError(f"unexpected text {token.text!r} before the curriculum")
            self.position += 1
        self.position += 1
        if self.peek() is not None and self.peek().kind == "dash":
            self.position += 1
        suffix = self.peek()
        if suffix is None or suffix.kind != "number" or not sections:
            raise CellError("curriculum group is incomplete")
        self.position += 1
        if self.peek() is not None and self.peek().kind == "close":
            self.position += 1
        return SectionPiece(sections, [], None, None, suffix.text)

    @staticmethod
    def flush(plain):
        if not plain:
            return []
        piece = SectionPiece(sections=list(plain), id_years=[], id_from=None, id_to=None)
        plain.clear()
        return [piece]

    def parse_clauses(self, inside):
        if not self.starts_clause():
            raise CellError("expected a section followed by its student ID restriction")
        pieces = []
        while self.starts_clause():
            pieces.append(self.parse_clause(inside))
        following = self.peek()
        if inside and following is not None and following.kind == "close":
            self.position += 1
        elif inside and following is not None:
            raise CellError(f"unexpected text {following.text!r} inside brackets")
        return pieces

    def parse_clause(self, inside):
        section = int(self.peek().text)
        self.position += 2
        years = []
        id_from = None
        id_to = None
        closed = False
        while True:
            token = self.peek()
            if token is None or token.kind == "close":
                break
            if token.kind == "comma":
                if inside or (not closed and self.comma_continues_clause()):
                    self.position += 1
                    continue
                break
            if is_conjunction(token):
                closed = False
                self.position += 1
                continue
            if token.kind != "number":
                raise CellError(f"unexpected text {token.text!r}")
            if self.starts_clause() or (closed and not inside):
                break
            if len(token.text) == YEAR_LENGTH:
                years.append(token.text)
                self.position += 1
            elif len(token.text) >= MIN_ID_LENGTH:
                if id_from is not None:
                    raise CellError("two student ID ranges in one restriction")
                id_from, id_to = self.read_range()
                closed = True
            elif inside:
                raise CellError(f"unexpected number {token.text!r} inside brackets")
            else:
                break
        if not years and id_from is None:
            raise CellError(f"section {section} has a restriction marker but no student IDs")
        return SectionPiece(sections=[section], id_years=years, id_from=id_from, id_to=id_to)

    def read_range(self):
        start = self.peek().text
        self.position += 1
        end = start
        following = self.peek()
        if following is not None and following.kind == "dash":
            self.position += 1
            last = self.peek()
            if last is None or last.kind != "number":
                raise CellError("student ID range has no end")
            end = last.text
            self.position += 1
        return start, end


def parse_sections_cell(text):
    return CellParser(text).parse()
