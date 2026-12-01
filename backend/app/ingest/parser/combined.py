from app.ingest.parser.grid import parse_date_grid
from app.ingest.parser.models import ParseResult
from app.ingest.parser.registrar import parse_registrar_pdf


def exam_slot(row):
    return (row.course_id, row.exam_date, row.start_time)


def parse_exam_pdf(path):
    table = parse_registrar_pdf(path)
    grid = parse_date_grid(path)
    covered = {exam_slot(row) for row in table.rows}
    extra = [row for row in grid.rows if exam_slot(row) not in covered]
    return ParseResult(rows=table.rows + extra, unparsed=table.unparsed + grid.unparsed)
