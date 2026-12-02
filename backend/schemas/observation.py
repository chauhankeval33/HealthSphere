from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field

class Observation(BaseModel):
    metric_code: str
    metric_name: str
    category: str
    value: Decimal = Field(allow_inf_nan=False)
    unit: str
    observation_date: date
    source_page: int = Field(ge=1)
    source_text: str = Field(min_length=1, max_length=2000)
