from fastapi import FastAPI, Depends
from app import studio, settings_api
from app.events import worker
import asyncio
from contextlib import suppress
from app.config import settings
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine
from app.models import Base
from app.routers import orders, webhooks, auth

app = FastAPI(title="Small Business CRM API", version="1.0.0")

# Настройка CORS для фронтенда
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.APP_URL or "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Подключение роутеров
app.include_router(auth.router)
app.include_router(studio.router)
app.include_router(orders.router, dependencies=[Depends(studio.access)])
app.include_router(webhooks.router)

@app.on_event("startup")
async def startup():
    # Создание таблиц в БД при запуске (для production лучше использовать Alembic)
    async with engine.begin() as conn:
        from sqlalchemy import inspect
        def setup(connection):
            schema=inspect(connection)
            if schema.has_table("users") and "organization_id" not in {c["name"] for c in schema.get_columns("users")}:
                raise RuntimeError("Legacy database: use a new database and import_legacy.py")
            Base.metadata.create_all(connection)
        await conn.run_sync(setup)
    app.state.workers=[asyncio.create_task(worker()) for _ in range(2)]

@app.on_event("shutdown")
async def shutdown():
    for task in app.state.workers:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
    await engine.dispose()

@app.get("/healthz")
async def root():
    return {"message": "CRM Backend is running successfully!"}
from collections import defaultdict, deque
from time import monotonic
from fastapi.responses import JSONResponse

_windows=defaultdict(deque)

@app.middleware("http")
async def rate_limit(request,call_next):
    path=request.url.path
    kind="login" if path in ("/auth/register","/auth/login") else "ai" if path.startswith("/orders/studio/ask/") else "api"
    now=monotonic()
    if len(_windows)>10000:
        for key in list(_windows):
            if not _windows[key] or _windows[key][-1]<now-60:
                del _windows[key]
    window=_windows[(request.client.host if request.client else "local",kind)]
    while window and window[0]<now-60:
        window.popleft()
    if len(window)>={"login":15,"ai":30,"api":1200}[kind]:
        return JSONResponse({"detail":"Слишком много запросов"},429,headers={"Retry-After":"60"})
    window.append(now)
    return await call_next(request)

from pathlib import Path
from fastapi.staticfiles import StaticFiles
if Path("public/index.html").is_file():
    app.mount("/",StaticFiles(directory="public",html=True),name="web")
else:
    app.add_api_route("/",root,methods=["GET"])
