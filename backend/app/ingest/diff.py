from dataclasses import dataclass, field


@dataclass
class Changes:
    added: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    changed: list[str] = field(default_factory=list)

    def __bool__(self):
        return bool(self.added or self.removed or self.changed)


def signature(row):
    return (
        row.course_suffix,
        tuple(row.sections),
        tuple(row.id_years),
        row.id_from,
        row.id_to,
        row.exam_date,
        row.start_time,
        row.end_time,
        row.room,
        row.part,
    )


def by_course(rows):
    courses = {}
    for row in rows:
        courses.setdefault(row.course_id, set()).add(signature(row))
    return courses


def changed_courses(old_rows, new_rows):
    old = by_course(old_rows)
    new = by_course(new_rows)
    return Changes(
        added=sorted(set(new) - set(old)),
        removed=sorted(set(old) - set(new)),
        changed=sorted(course for course in set(old) & set(new) if old[course] != new[course]),
    )
