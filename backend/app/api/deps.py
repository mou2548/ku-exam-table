from fastapi import HTTPException, Request
from sqlalchemy.orm import Session


def get_http_client(request: Request):
    return request.app.state.http_client


def get_session(request: Request):
    engine = request.app.state.engine
    if engine is None:
        raise HTTPException(status_code=503, detail="database_unavailable")
    with Session(engine) as session:
        yield session
