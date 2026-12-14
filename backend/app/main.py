"""Entry point FastAPI – DataToolHub."""
import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import dev, excel, files, mongo, mysql, production, quality
from app.core import cleanup_task
from app.core.config import CORS_ORIGINS, MAX_FILE_MB, TEMP_TTL_SECONDS
from app.core.exceptions import register_handlers
from app.models.responses import Health

PUBLIC_API = os.getenv("PUBLIC_API") == "1" or bool(os.getenv("RAILWAY_ENVIRONMENT_ID"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    cleanup_task.purge(0)  # dọn sạch file tạm còn sót khi khởi động
    tasks = [asyncio.create_task(cleanup_task.cleanup_loop())]
    if not PUBLIC_API:
        tasks.extend([asyncio.create_task(mysql.sessions.cleanup()), asyncio.create_task(mongo.sessions.cleanup())])
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(title="DataToolHub API", version="1.1.0", lifespan=lifespan)
register_handlers(app)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["*"])

for r in (excel.router, quality.router, production.router, files.router, dev.router):
    app.include_router(r)
if not PUBLIC_API:
    app.include_router(mysql.router)
    app.include_router(mongo.router)


@app.get("/api/health", response_model=Health)
def health():
    return Health(status="ok", max_file_mb=MAX_FILE_MB, temp_ttl_seconds=TEMP_TTL_SECONDS)
