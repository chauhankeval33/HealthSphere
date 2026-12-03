from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class DashboardKPIs(BaseModel):
    total_patients: int = Field(ge=0)
    total_documents: int = Field(ge=0)
    total_observations: int = Field(ge=0)
    total_visit_notes: int = Field(ge=0)
    unverified_observations: int = Field(ge=0)
    reports_requiring_review: int = Field(ge=0)
    completed_extractions: int = Field(ge=0)
    not_started_extractions: int = Field(ge=0)


class MonthlyActivity(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    reports: int = Field(ge=0)
    patients: int = Field(ge=0)
    visits: int = Field(ge=0)


class MeasurementType(BaseModel):
    metric_code: str
    metric_name: str
    total: int = Field(ge=0)


class RecentActivity(BaseModel):
    event_id: UUID
    patient_id: UUID
    patient_name: str
    event_type: Literal[
        "document_uploaded",
        "visit_note_created",
    ]
    title: str
    event_at: datetime


class DashboardOverview(BaseModel):
    generated_at: datetime
    timezone: Literal["UTC"]
    months: int = Field(ge=1, le=24)
    kpis: DashboardKPIs
    monthly_activity: list[MonthlyActivity]
    measurement_types: list[MeasurementType]
    extraction_statuses: dict[str, int]
    indexing_statuses: dict[str, int]
    recent_activity: list[RecentActivity]
