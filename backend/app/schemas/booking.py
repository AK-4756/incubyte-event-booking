from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from app.schemas.event import EventResponse


class BookingCreate(BaseModel):
    tickets: StrictInt = Field(gt=0)


class AddSeatsRequest(BaseModel):
    seats: StrictInt = Field(gt=0)


class BookingResponse(BaseModel):
    id: int
    user_id: int
    event_id: int
    tickets: int
    total_price: float
    booked_at: datetime
    status: str
    event: EventResponse | None = None

    model_config = ConfigDict(from_attributes=True)
