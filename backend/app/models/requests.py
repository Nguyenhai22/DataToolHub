from pydantic import BaseModel, Field


class PythonFormatRequest(BaseModel):
    code: str = Field(..., max_length=500_000)
    line_length: int = Field(88, ge=40, le=200)
