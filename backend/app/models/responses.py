from pydantic import BaseModel


class Health(BaseModel):
    status: str
    max_file_mb: int
    temp_ttl_seconds: int
