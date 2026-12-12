from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import get_current_user, require_admin
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User
from app.schemas.booking import AddSeatsRequest, BookingCreate, BookingResponse
from app.schemas.event import EventResponse
from app.services.booking_service import BookingService

router = APIRouter(prefix="/api", tags=["Bookings"])


def get_booking_service(db: Session = Depends(get_db)) -> BookingService:
    return BookingService(db)


@router.post(
    "/events/{event_id}/book",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_tickets(
    event_id: int,
    payload: BookingCreate,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> Booking:
    return booking_service.book_tickets(
        user_id=current_user.id,
        event_id=event_id,
        tickets=payload.tickets,
    )


@router.post(
    "/events/{event_id}/add-seats",
    response_model=EventResponse,
    status_code=status.HTTP_200_OK,
)
def add_seats(
    event_id: int,
    payload: AddSeatsRequest,
    _: User = Depends(require_admin),
    booking_service: BookingService = Depends(get_booking_service),
) -> Event:
    return booking_service.add_seats(event_id=event_id, seats=payload.seats)


@router.get(
    "/bookings/me",
    response_model=list[BookingResponse],
    status_code=status.HTTP_200_OK,
)
def list_my_bookings(
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> list[Booking]:
    return booking_service.get_user_bookings(user_id=current_user.id)


@router.post(
    "/bookings/{booking_id}/cancel",
    response_model=BookingResponse,
    status_code=status.HTTP_200_OK,
)
def cancel_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> Booking:
    return booking_service.cancel_booking(
        user_id=current_user.id,
        booking_id=booking_id,
    )
