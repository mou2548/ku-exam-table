import os
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api.exams import router as exams_router
from app.api.ics import router as ics_router
from app.api.own import router as own_router
from app.db.session import make_engine


@asynccontextmanager
async def lifespan(app):
    engine = make_engine() if os.environ.get("DATABASE_URL") else None
    app.state.engine = engine
    async with httpx.AsyncClient() as client:
        app.state.http_client = client
        yield
    if engine is not None:
        engine.dispose()


app = FastAPI(
    title="KU Exam Schedule",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.include_router(exams_router)
app.include_router(ics_router)
app.include_router(own_router)


@app.middleware("http")
async def no_store(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_request(request, error):
    return JSONResponse({"detail": "invalid_request"}, status_code=422)


@app.get("/api/health")
def health():
    return {"status": "ok"}
