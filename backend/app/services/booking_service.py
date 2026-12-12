from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.booking import Booking
from app.models.event import Event
from app.services.event_service import _ensure_utc


class BookingService:
    def __init__(self, db: Session) -> None:
        self._db = db

    def book_tickets(self, user_id: int, event_id: int, tickets: int) -> Booking:
        event = self._db.get(Event, event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Event not found.",
            )

        now_utc = datetime.now(timezone.utc)
        if _ensure_utc(event.date_time) <= now_utc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot book tickets for a past event.",
            )

        if tickets > event.seats_available:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Not enough seats available.",
            )

        event.seats_available -= tickets
        booking = Booking(
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            total_price=round(event.ticket_price * tickets, 2),
            status="confirmed",
        )

        self._db.add(booking)
        self._db.commit()
        self._db.refresh(booking)
        return booking

    def add_seats(self, event_id: int, seats: int) -> Event:
        event = self._db.get(Event, event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Event not found.",
            )

        event.seats_available += seats
        self._db.commit()
        self._db.refresh(event)
        return event

    def get_user_bookings(self, user_id: int) -> list[Booking]:
        stmt = (
            select(Booking)
            .options(joinedload(Booking.event))
            .where(Booking.user_id == user_id)
            .order_by(Booking.booked_at.desc())
        )
        return list(self._db.scalars(stmt).all())

    def cancel_booking(self, user_id: int, booking_id: int) -> Booking:
        stmt = (
            select(Booking)
            .options(joinedload(Booking.event))
            .where(Booking.id == booking_id)
        )
        booking = self._db.scalar(stmt)
        if booking is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found.",
            )

        if booking.user_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to cancel this booking.",
            )

        if booking.status == "cancelled":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Booking is already cancelled.",
            )

        now_utc = datetime.now(timezone.utc)
        if _ensure_utc(booking.event.date_time) <= now_utc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot cancel a booking for an event that has already started or passed.",
            )

        booking.status = "cancelled"
        booking.event.seats_available += booking.tickets

        self._db.commit()
        self._db.refresh(booking)
        return booking
