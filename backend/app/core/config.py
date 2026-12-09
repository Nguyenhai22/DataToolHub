"""Cấu hình lõi – đọc từ biến môi trường."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
TEMP_DIR = Path(os.getenv("TEMP_DIR", BASE_DIR / "temp"))
UPLOAD_DIR = TEMP_DIR / "uploads"
OUTPUT_DIR = TEMP_DIR / "outputs"

MAX_FILE_MB = int(os.getenv("MAX_FILE_MB", "50"))
MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024
TEMP_TTL_SECONDS = int(os.getenv("TEMP_TTL_SECONDS", "300"))
CLEANUP_INTERVAL_SECONDS = int(os.getenv("CLEANUP_INTERVAL_SECONDS", "60"))
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

for _d in (UPLOAD_DIR, OUTPUT_DIR):
    _d.mkdir(parents=True, exist_ok=True)
