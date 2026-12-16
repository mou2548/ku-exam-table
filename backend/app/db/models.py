from datetime import date, datetime, time

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint("exam_type IN ('midterm', 'final')", name="exam_type_known"),
        CheckConstraint("status IN ('quarantined', 'published')", name="status_known"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(Text)
    sha256: Mapped[str] = mapped_column(String(64), unique=True)
    publisher: Mapped[str] = mapped_column(String(16))
    campus: Mapped[str] = mapped_column(String(32))
    term: Mapped[str] = mapped_column(String(8))
    exam_type: Mapped[str] = mapped_column(String(16))
    version_label: Mapped[str | None] = mapped_column(String(64))
    is_draft: Mapped[bool]
    status: Mapped[str] = mapped_column(String(16))
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ExamRow(Base):
    __tablename__ = "exam_rows"
    __table_args__ = (
        CheckConstraint("length(course_id) = 8", name="course_id_has_8_digits"),
        Index("ix_exam_rows_course_id", "course_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"))
    course_id: Mapped[str] = mapped_column(String(8))
    course_suffix: Mapped[str | None] = mapped_column(String(4))
    sections: Mapped[list[int]] = mapped_column(JSON)
    id_years: Mapped[list[str]] = mapped_column(JSON)
    id_from: Mapped[str | None] = mapped_column(String(16))
    id_to: Mapped[str | None] = mapped_column(String(16))
    exam_date: Mapped[date]
    start_time: Mapped[time]
    end_time: Mapped[time]
    room: Mapped[str | None] = mapped_column(Text)
    building: Mapped[str | None] = mapped_column(Text)
    part: Mapped[str | None] = mapped_column(String(8))
    dept_run: Mapped[bool]
    online_in_room: Mapped[bool]
    contact_instructor: Mapped[bool]
    page: Mapped[int]
    problem: Mapped[str | None] = mapped_column(Text)


class OwnExam(Base):
    __tablename__ = "own_exams"
    __table_args__ = (
        CheckConstraint("exam_type IN ('midterm', 'final')", name="own_exam_type_known"),
        CheckConstraint("part IN ('lect', 'lab')", name="own_exam_part_known"),
        Index("ix_own_exams_owner_term", "owner", "term"),
    )

    owner: Mapped[str] = mapped_column(String(64), primary_key=True)
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    term: Mapped[str] = mapped_column(String(8))
    exam_type: Mapped[str] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(String(80))
    code: Mapped[str] = mapped_column(String(20))
    exam_date: Mapped[date]
    start_time: Mapped[time]
    end_time: Mapped[time]
    room: Mapped[str] = mapped_column(String(40))
    note: Mapped[str] = mapped_column(String(200))
    course_id: Mapped[str | None] = mapped_column(String(8))
    course_suffix: Mapped[str | None] = mapped_column(String(4))
    sections: Mapped[list[str]] = mapped_column(JSON, default=list, server_default=text("'[]'"))
    part: Mapped[str | None] = mapped_column(String(4))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
