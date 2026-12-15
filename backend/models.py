from datetime import datetime
from typing import Generic, Literal, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

Status = Literal["new", "assigned", "in_progress", "resolved"]
T = TypeVar("T")


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Assistance(Model):
    original_text: str
    language: str
    arabic_text: str
    category: Literal["lost", "mobility", "medical", "security", "other"]
    priority: Literal["normal", "high", "urgent"]
    route: Literal["visitor_support", "mobility_support", "medical_support",
                   "security_support", "manual_review"]
    reply: str
    needs_review: bool


class Location(Model):
    status: Literal["matched", "unknown"]
    landmark_id: str | None
    landmark_name: str | None
    lat: float | None = Field(ge=-90, le=90)
    lng: float | None = Field(ge=-180, le=180)
    similarity: float | None
    source: Literal["visual", "gps", "fused", "none"]
    candidates: list[dict]

    @model_validator(mode="after")
    def check_coordinates(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Coordinates must be paired")
        if (self.source == "none") != (self.lat is None):
            raise ValueError("Coordinate source mismatch")
        return self


class Update(Model):
    status: Status


class Report(Update):
    id: UUID
    created_at: datetime
    assistance: Assistance
    location: Location


class Created(Report):
    tracking_token: str


class Health(Model):
    database: str
    language: str
    vision: str
    staff_configured: bool


class Success(Model, Generic[T]):
    ok: Literal[True] = True
    data: T
    error: None = None


class Error(Model):
    code: str
    message: str


class Failure(Model):
    ok: Literal[False] = False
    data: None = None
    error: Error
