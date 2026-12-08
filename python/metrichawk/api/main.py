import threading
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from metrichawk.api.ai import router as ai_router
from metrichawk.api.analytics import router as analytics_router
from metrichawk.api.auth import router as auth_router
from metrichawk.api.decisions import router as decisions_router
from metrichawk.api.experiments import router as experiments_router
from metrichawk.api.governance import router as governance_router
from metrichawk.api.health import router as health_router
from metrichawk.api.ingest import router as ingest_router
from metrichawk.api.instrumentation import router as instrumentation_router
from metrichawk.api.intelligence import router as intelligence_router
from metrichawk.api.keys import router as keys_router
from metrichawk.api.metrics import router as metrics_router
from metrichawk.api.products import router as products_router
from metrichawk.api.workspace import router as workspace_router
from metrichawk.core.config import get_settings
from metrichawk.core.observability import init_sentry
from metrichawk.worker.main import run_worker_loop

settings = get_settings()
init_sentry()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop_event: threading.Event | None = None
    worker_thread: threading.Thread | None = None
    if get_settings().embedded_worker_enabled:
        stop_event = threading.Event()
        worker_thread = threading.Thread(
            target=run_worker_loop,
            args=(stop_event,),
            name="metrichawk-embedded-worker",
            daemon=True,
        )
        worker_thread.start()
    try:
        yield
    finally:
        if stop_event is not None:
            stop_event.set()
        if worker_thread is not None:
            worker_thread.join(timeout=3.0)


app = FastAPI(
    title="MetricHawk API",
    version="0.2.0",
    description="MetricHawk Product Intelligence Platform API — analytics, statistical integrity & governance.",
    docs_url="/docs" if settings.api_docs_enabled and settings.environment == "development" else None,
    redoc_url=None,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Workspace-Id", "X-Product-Id", "Idempotency-Key"],
)


@app.middleware("http")
async def security_and_request_id_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    if request.url.path.startswith("/api/v1/ingest"):
        content_length = request.headers.get("content-length")
        if content_length and content_length.isdigit() and int(content_length) > get_settings().max_ingest_body_bytes:
            response = JSONResponse({"detail": {"code": "PAYLOAD_TOO_LARGE"}}, status_code=413)
        else:
            response = await call_next(request)
    else:
        response = await call_next(request)
    response.headers["X-Request-Id"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(ingest_router)
app.include_router(products_router)
app.include_router(instrumentation_router)
app.include_router(keys_router)
app.include_router(workspace_router)
app.include_router(metrics_router)
app.include_router(analytics_router)
app.include_router(experiments_router)
app.include_router(decisions_router)
app.include_router(ai_router)
app.include_router(governance_router)
app.include_router(intelligence_router)


@app.get("/")
def root():
    return {"service": "MetricHawk API", "version": "0.2.0", "status": "active"}
