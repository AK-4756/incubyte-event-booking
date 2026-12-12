from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
from fastapi.testclient import TestClient


def _iso_offset(days: int = 10, hours: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days, hours=hours)).isoformat()


def _register_and_get_headers(
    client: TestClient,
    email: str,
    password: str = "UserPassword123!",
    full_name: str = "Second User",
    role: str = "user",
) -> dict[str, str]:
    reg_res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": full_name,
            "role": role,
        },
    )
    assert reg_res.status_code == 201

    login_res = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _event_payload(
    *,
    event_code: str = "BK-EVT-001",
    name: str = "Acoustic Live Session",
    venue: str = "City Hall",
    category: str = "concert",
    date_time: str | None = None,
    ticket_price: float = 50.0,
    seats_available: int = 20,
) -> dict[str, Any]:
    return {
        "event_code": event_code,
        "name": name,
        "venue": venue,
        "category": category,
        "date_time": date_time or _iso_offset(days=10),
        "ticket_price": ticket_price,
        "seats_available": seats_available,
    }


def _create_event(
    client: TestClient,
    admin_headers: dict[str, str],
    **overrides: Any,
) -> dict[str, Any]:
    response = client.post(
        "/api/events",
        json=_event_payload(**overrides),
        headers=admin_headers,
    )
    assert response.status_code == 201
    return response.json()


def _get_event_seats(
    client: TestClient,
    headers: dict[str, str],
    event_id: int,
) -> int:
    """Fetch current seats_available via search so both upcoming and past events are found."""
    response = client.get("/api/events/search", headers=headers)
    assert response.status_code == 200
    for event in response.json():
        if event["id"] == event_id:
            return event["seats_available"]
    raise AssertionError(f"Event {event_id} not found in search results.")


class TestTicketBooking:
    def test_authenticated_user_can_book_tickets_and_deducts_seats(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="BK-OK-1",
            ticket_price=45.5,
            seats_available=10,
        )
        me = client.get("/api/auth/me", headers=user_headers).json()

        response = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=user_headers,
        )

        assert response.status_code == 201
        data = response.json()
        assert data["id"] is not None
        assert data["user_id"] == me["id"]
        assert data["event_id"] == event["id"]
        assert data["tickets"] == 2
        assert float(data["total_price"]) == pytest.approx(91.0)
        assert data["booked_at"] is not None
        assert data["status"] == "confirmed"
        assert _get_event_seats(client, user_headers, event["id"]) == 8

    def test_booking_retains_price_snapshot_after_event_price_update(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="BK-SNAP-1",
            ticket_price=40.0,
            seats_available=15,
        )

        book_res = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 3},
            headers=user_headers,
        )
        assert book_res.status_code == 201
        booking_id = book_res.json()["id"]
        assert float(book_res.json()["total_price"]) == pytest.approx(120.0)

        # Admin raises the ticket price after the booking is confirmed
        update_payload = _event_payload(
            event_code=event["event_code"],
            name=event["name"],
            venue=event["venue"],
            category=event["category"],
            date_time=event["date_time"],
            ticket_price=99.0,
            seats_available=12,
        )
        update_res = client.put(
            f"/api/events/{event['id']}",
            json=update_payload,
            headers=admin_headers,
        )
        assert update_res.status_code == 200

        my_bookings = client.get("/api/bookings/me", headers=user_headers)
        assert my_bookings.status_code == 200
        matched = next(b for b in my_bookings.json() if b["id"] == booking_id)
        assert float(matched["total_price"]) == pytest.approx(120.0)

    @pytest.mark.parametrize("invalid_tickets", [0, -2, 1.5, "two"])
    def test_book_invalid_ticket_quantity_rejected_without_changing_seats(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
        invalid_tickets: Any,
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code=f"BK-INV-{invalid_tickets}",
            seats_available=10,
        )

        response = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": invalid_tickets},
            headers=user_headers,
        )

        assert response.status_code in (400, 422)
        assert _get_event_seats(client, user_headers, event["id"]) == 10

    def test_book_more_tickets_than_available_rejected_without_changing_seats(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="BK-OVER-1",
            seats_available=3,
        )

        response = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 4},
            headers=user_headers,
        )

        assert response.status_code in (400, 409)
        assert _get_event_seats(client, user_headers, event["id"]) == 3

    def test_book_past_event_rejected_with_400_without_changing_seats(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        past_event = _create_event(
            client,
            admin_headers,
            event_code="BK-PAST-1",
            date_time=_iso_offset(days=-1),
            seats_available=12,
        )

        response = client.post(
            f"/api/events/{past_event['id']}/book",
            json={"tickets": 1},
            headers=user_headers,
        )

        assert response.status_code == 400
        assert _get_event_seats(client, user_headers, past_event["id"]) == 12

    def test_book_missing_event_returns_404(
        self, client: TestClient, user_headers: dict[str, str]
    ) -> None:
        response = client.post(
            "/api/events/999999/book",
            json={"tickets": 1},
            headers=user_headers,
        )
        assert response.status_code == 404

    def test_book_unauthenticated_returns_401(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        event = _create_event(client, admin_headers, event_code="BK-AUTH-1")

        response = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 1},
        )
        assert response.status_code == 401


class TestAddSeats:
    def test_admin_can_add_seats_returns_200_and_increases_inventory(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="SEATS-1",
            seats_available=25,
        )

        response = client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": 50},
            headers=admin_headers,
        )

        assert response.status_code == 200
        assert response.json()["seats_available"] == 75
        assert _get_event_seats(client, user_headers, event["id"]) == 75

    def test_regular_user_cannot_add_seats_returns_403(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="SEATS-LOCK",
            seats_available=25,
        )

        response = client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": 10},
            headers=user_headers,
        )

        assert response.status_code == 403
        assert _get_event_seats(client, user_headers, event["id"]) == 25

    @pytest.mark.parametrize("invalid_seats", [0, -10, 5.5])
    def test_add_seats_rejects_non_positive_or_fractional_values(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        invalid_seats: Any,
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code=f"SEATS-INV-{invalid_seats}",
            seats_available=20,
        )

        response = client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": invalid_seats},
            headers=admin_headers,
        )

        assert response.status_code in (400, 422)
        assert _get_event_seats(client, admin_headers, event["id"]) == 20

    def test_add_seats_missing_event_returns_404(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        response = client.post(
            "/api/events/999999/add-seats",
            json={"seats": 10},
            headers=admin_headers,
        )
        assert response.status_code == 404


class TestMyBookings:
    def test_get_my_bookings_returns_only_logged_in_users_bookings(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        other_user_headers = _register_and_get_headers(
            client,
            email="other-buyer@example.com",
            full_name="Other Buyer",
        )
        event = _create_event(
            client,
            admin_headers,
            event_code="MY-BK-1",
            seats_available=30,
        )

        user_booking = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=user_headers,
        )
        assert user_booking.status_code == 201

        other_booking = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 3},
            headers=other_user_headers,
        )
        assert other_booking.status_code == 201

        response = client.get("/api/bookings/me", headers=user_headers)

        assert response.status_code == 200
        ids = [b["id"] for b in response.json()]
        assert user_booking.json()["id"] in ids
        assert other_booking.json()["id"] not in ids

    def test_get_my_bookings_unauthenticated_returns_401(
        self, client: TestClient
    ) -> None:
        response = client.get("/api/bookings/me")
        assert response.status_code == 401


class TestBookingCancellation:
    def test_owner_can_cancel_confirmed_upcoming_booking_and_restores_seats(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="CANC-OK-1",
            seats_available=10,
        )
        booking = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 4},
            headers=user_headers,
        ).json()
        assert _get_event_seats(client, user_headers, event["id"]) == 6

        response = client.post(
            f"/api/bookings/{booking['id']}/cancel",
            headers=user_headers,
        )

        assert response.status_code == 200
        assert response.json()["status"] == "cancelled"
        assert _get_event_seats(client, user_headers, event["id"]) == 10

    def test_other_user_cannot_cancel_someone_elses_booking_returns_403(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        other_user_headers = _register_and_get_headers(
            client,
            email="intruder@example.com",
            full_name="Intruder User",
        )
        event = _create_event(
            client,
            admin_headers,
            event_code="CANC-OWN-1",
            seats_available=10,
        )
        booking = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 3},
            headers=user_headers,
        ).json()

        response = client.post(
            f"/api/bookings/{booking['id']}/cancel",
            headers=other_user_headers,
        )

        assert response.status_code == 403
        assert _get_event_seats(client, user_headers, event["id"]) == 7

    def test_cancel_already_cancelled_booking_returns_400_no_double_refund(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="CANC-DUP-1",
            seats_available=10,
        )
        booking = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=user_headers,
        ).json()

        first_cancel = client.post(
            f"/api/bookings/{booking['id']}/cancel",
            headers=user_headers,
        )
        assert first_cancel.status_code == 200
        assert _get_event_seats(client, user_headers, event["id"]) == 10

        second_cancel = client.post(
            f"/api/bookings/{booking['id']}/cancel",
            headers=user_headers,
        )
        assert second_cancel.status_code == 400
        assert _get_event_seats(client, user_headers, event["id"]) == 10

    def test_cancel_booking_for_past_event_returns_400_without_restoring_seats(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        event = _create_event(
            client,
            admin_headers,
            event_code="CANC-PAST-1",
            date_time=_iso_offset(days=2),
            seats_available=10,
        )
        booking = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=user_headers,
        ).json()
        assert _get_event_seats(client, user_headers, event["id"]) == 8

        # Move event date_time into the past to simulate cancellation after event start
        past_update = _event_payload(
            event_code=event["event_code"],
            name=event["name"],
            venue=event["venue"],
            category=event["category"],
            date_time=_iso_offset(days=0, hours=-2),
            ticket_price=event["ticket_price"],
            seats_available=8,
        )
        update_res = client.put(
            f"/api/events/{event['id']}",
            json=past_update,
            headers=admin_headers,
        )
        assert update_res.status_code == 200

        response = client.post(
            f"/api/bookings/{booking['id']}/cancel",
            headers=user_headers,
        )

        assert response.status_code == 400
        assert _get_event_seats(client, user_headers, event["id"]) == 8

    def test_cancel_missing_booking_returns_404(
        self, client: TestClient, user_headers: dict[str, str]
    ) -> None:
        response = client.post(
            "/api/bookings/999999/cancel",
            headers=user_headers,
        )
        assert response.status_code == 404
