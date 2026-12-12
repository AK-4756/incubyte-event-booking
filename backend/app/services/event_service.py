from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.event import Event
from app.schemas.event import EventCreate, EventUpdate


def _ensure_utc(dt: datetime) -> datetime:
    """Normalize naive or offset-aware datetimes to UTC for safe SQLite comparisons."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class EventService:
    def __init__(self, db: Session) -> None:
        self._db = db

    def get_event_by_id(self, event_id: int) -> Event | None:
        return self._db.get(Event, event_id)

    def get_event_by_code(self, event_code: str) -> Event | None:
        stmt = select(Event).where(Event.event_code == event_code)
        return self._db.scalar(stmt)

    def create_event(self, payload: EventCreate) -> Event:
        if self.get_event_by_code(payload.event_code) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An event with this event_code already exists.",
            )

        event = Event(
            event_code=payload.event_code,
            name=payload.name,
            venue=payload.venue,
            category=payload.category,
            date_time=_ensure_utc(payload.date_time),
            ticket_price=payload.ticket_price,
            seats_available=payload.seats_available,
        )
        self._db.add(event)
        self._db.commit()
        self._db.refresh(event)
        return event

    def list_upcoming_events(self) -> list[Event]:
        now_utc = datetime.now(timezone.utc)
        stmt = select(Event).order_by(Event.date_time.asc())
        events = list(self._db.scalars(stmt).all())
        return [
            event for event in events if _ensure_utc(event.date_time) > now_utc
        ]

    def search_events(
        self,
        *,
        name: str | None = None,
        venue: str | None = None,
        category: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        min_price: float | None = None,
        max_price: float | None = None,
    ) -> list[Event]:
        stmt = select(Event)

        if name is not None and name.strip():
            stmt = stmt.where(Event.name.ilike(f"%{name.strip()}%"))

        if venue is not None and venue.strip():
            stmt = stmt.where(Event.venue.ilike(f"%{venue.strip()}%"))

        if category is not None and category.strip():
            stmt = stmt.where(
                func.lower(Event.category) == category.strip().lower()
            )

        if min_price is not None:
            stmt = stmt.where(Event.ticket_price >= min_price)

        if max_price is not None:
            stmt = stmt.where(Event.ticket_price <= max_price)

        stmt = stmt.order_by(Event.date_time.asc())
        events = list(self._db.scalars(stmt).all())

        if start_date is not None:
            start_utc = _ensure_utc(start_date)
            events = [
                event
                for event in events
                if _ensure_utc(event.date_time) >= start_utc
            ]

        if end_date is not None:
            end_utc = _ensure_utc(end_date)
            events = [
                event
                for event in events
                if _ensure_utc(event.date_time) <= end_utc
            ]

        return events

    def update_event(self, event_id: int, payload: EventUpdate) -> Event:
        event = self.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Event not found.",
            )

        existing_with_code = self.get_event_by_code(payload.event_code)
        if existing_with_code is not None and existing_with_code.id != event_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An event with this event_code already exists.",
            )

        event.event_code = payload.event_code
        event.name = payload.name
        event.venue = payload.venue
        event.category = payload.category
        event.date_time = _ensure_utc(payload.date_time)
        event.ticket_price = payload.ticket_price
        event.seats_available = payload.seats_available

        self._db.commit()
        self._db.refresh(event)
        return event

    def delete_event(self, event_id: int) -> None:
        event = self.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Event not found.",
            )

        self._db.delete(event)
        self._db.commit()
