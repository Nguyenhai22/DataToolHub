"""(BẢO MẬT) Tác vụ nền xóa file tạm quá hạn trong temp/uploads và temp/outputs."""
import asyncio
import time
from pathlib import Path

from app.core.config import CLEANUP_INTERVAL_SECONDS, OUTPUT_DIR, TEMP_TTL_SECONDS, UPLOAD_DIR


def purge(ttl: int = TEMP_TTL_SECONDS) -> int:
    now, removed = time.time(), 0
    for folder in (UPLOAD_DIR, OUTPUT_DIR):
        for p in Path(folder).glob("*"):
            try:
                if p.is_file() and (ttl == 0 or now - p.stat().st_mtime >= ttl):
                    p.unlink(missing_ok=True)
                    removed += 1
            except OSError:
                pass
    return removed


async def cleanup_loop() -> None:
    while True:
        await asyncio.sleep(CLEANUP_INTERVAL_SECONDS)
        await asyncio.to_thread(purge)
