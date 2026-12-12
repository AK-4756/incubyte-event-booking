from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi.testclient import TestClient


def _iso_offset(days: int = 10, hours: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days, hours=hours)).isoformat()


def _event_payload(
    *,
    event_code: str = "EVT-1001",
    name: str = "Indie Rock Night",
    venue: str = "Grand Arena",
    category: str = "concert",
    date_time: str | None = None,
    ticket_price: float = 49.99,
    seats_available: int = 150,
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
    headers: dict[str, str],
    **overrides: Any,
) -> Any:
    return client.post(
        "/api/events",
        json=_event_payload(**overrides),
        headers=headers,
    )


class TestEventAuthentication:
    def test_list_events_unauthenticated_returns_401(
        self, client: TestClient
    ) -> None:
        response = client.get("/api/events")
        assert response.status_code == 401

    def test_search_events_unauthenticated_returns_401(
        self, client: TestClient
    ) -> None:
        response = client.get("/api/events/search", params={"category": "concert"})
        assert response.status_code == 401


class TestEventCreation:
    def test_admin_can_create_event_returns_201(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        payload = _event_payload(
            event_code="CONC-2026",
            name="Midnight Jazz Session",
            venue="Blue Note Hall",
            category="concert",
            ticket_price=75.50,
            seats_available=200,
        )

        response = client.post("/api/events", json=payload, headers=admin_headers)

        assert response.status_code == 201
        data = response.json()
        assert data["id"] is not None
        assert data["event_code"] == "CONC-2026"
        assert data["name"] == "Midnight Jazz Session"
        assert data["venue"] == "Blue Note Hall"
        assert data["category"] == "concert"
        assert float(data["ticket_price"]) == 75.50
        assert data["seats_available"] == 200

    def test_regular_user_cannot_create_event_returns_403(
        self, client: TestClient, user_headers: dict[str, str]
    ) -> None:
        response = _create_event(client, user_headers, event_code="USER-BLOCKED")
        assert response.status_code == 403

    def test_create_event_duplicate_event_code_returns_409(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        first = _create_event(client, admin_headers, event_code="DUP-CODE-1")
        assert first.status_code == 201

        second = _create_event(
            client,
            admin_headers,
            event_code="DUP-CODE-1",
            name="Different Event Name",
        )
        assert second.status_code == 409


class TestEventListing:
    def test_list_events_returns_only_upcoming_events(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        past_res = _create_event(
            client,
            admin_headers,
            event_code="PAST-001",
            name="Yesterday Expo",
            date_time=_iso_offset(days=-2),
        )
        assert past_res.status_code == 201

        upcoming_res = _create_event(
            client,
            admin_headers,
            event_code="FUTURE-001",
            name="Next Week Summit",
            date_time=_iso_offset(days=7),
        )
        assert upcoming_res.status_code == 201

        response = client.get("/api/events", headers=user_headers)

        assert response.status_code == 200
        events = response.json()
        codes = [event["event_code"] for event in events]
        assert "FUTURE-001" in codes
        assert "PAST-001" not in codes


class TestEventSearch:
    def _seed_catalog(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        catalog = [
            _event_payload(
                event_code="SRCH-1",
                name="PyCon Tech Conference",
                venue="Metro Convention Center",
                category="conference",
                date_time=_iso_offset(days=5),
                ticket_price=120.0,
                seats_available=300,
            ),
            _event_payload(
                event_code="SRCH-2",
                name="Rocking Symphony Concert",
                venue="City Philharmonic Hall",
                category="concert",
                date_time=_iso_offset(days=15),
                ticket_price=60.0,
                seats_available=120,
            ),
            _event_payload(
                event_code="SRCH-3",
                name="Champions Cricket Final",
                venue="National Stadium",
                category="sports",
                date_time=_iso_offset(days=25),
                ticket_price=250.0,
                seats_available=500,
            ),
            _event_payload(
                event_code="SRCH-4",
                name="Classic Hamlet Theatre",
                venue="Metro Playhouse",
                category="theatre",
                date_time=_iso_offset(days=12),
                ticket_price=40.0,
                seats_available=80,
            ),
        ]
        for item in catalog:
            res = client.post("/api/events", json=item, headers=admin_headers)
            assert res.status_code == 201

    def test_search_by_name_partial_case_insensitive(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        self._seed_catalog(client, admin_headers)

        response = client.get(
            "/api/events/search",
            params={"name": "symphony"},
            headers=user_headers,
        )

        assert response.status_code == 200
        codes = [e["event_code"] for e in response.json()]
        assert codes == ["SRCH-2"]

    def test_search_by_venue_partial_case_insensitive(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        self._seed_catalog(client, admin_headers)

        response = client.get(
            "/api/events/search",
            params={"venue": "metro"},
            headers=user_headers,
        )

        assert response.status_code == 200
        codes = {e["event_code"] for e in response.json()}
        assert codes == {"SRCH-1", "SRCH-4"}

    def test_search_by_category(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        self._seed_catalog(client, admin_headers)

        response = client.get(
            "/api/events/search",
            params={"category": "sports"},
            headers=user_headers,
        )

        assert response.status_code == 200
        codes = [e["event_code"] for e in response.json()]
        assert codes == ["SRCH-3"]

    def test_search_by_date_range(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        self._seed_catalog(client, admin_headers)

        response = client.get(
            "/api/events/search",
            params={
                "start_date": _iso_offset(days=10),
                "end_date": _iso_offset(days=20),
            },
            headers=user_headers,
        )

        assert response.status_code == 200
        codes = {e["event_code"] for e in response.json()}
        assert codes == {"SRCH-2", "SRCH-4"}

    def test_search_by_price_range(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        self._seed_catalog(client, admin_headers)

        response = client.get(
            "/api/events/search",
            params={"min_price": 50, "max_price": 150},
            headers=user_headers,
        )

        assert response.status_code == 200
        codes = {e["event_code"] for e in response.json()}
        assert codes == {"SRCH-1", "SRCH-2"}

    def test_search_with_combined_filters(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        self._seed_catalog(client, admin_headers)

        response = client.get(
            "/api/events/search",
            params={
                "venue": "metro",
                "category": "theatre",
                "start_date": _iso_offset(days=10),
                "end_date": _iso_offset(days=14),
                "min_price": 20,
                "max_price": 50,
            },
            headers=user_headers,
        )

        assert response.status_code == 200
        codes = [e["event_code"] for e in response.json()]
        assert codes == ["SRCH-4"]


class TestEventUpdate:
    def test_admin_can_update_event_keeping_same_event_code(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        created = _create_event(
            client,
            admin_headers,
            event_code="UPD-100",
            name="Original Name",
            ticket_price=50.0,
        ).json()

        updated_payload = _event_payload(
            event_code="UPD-100",
            name="Updated Name",
            venue="New Arena",
            category="conference",
            ticket_price=85.0,
            seats_available=250,
        )

        response = client.put(
            f"/api/events/{created['id']}",
            json=updated_payload,
            headers=admin_headers,
        )

        assert response.status_code == 200
        data = response.json()
        assert data["id"] == created["id"]
        assert data["event_code"] == "UPD-100"
        assert data["name"] == "Updated Name"
        assert data["venue"] == "New Arena"
        assert float(data["ticket_price"]) == 85.0
        assert data["seats_available"] == 250

    def test_update_event_to_another_events_code_returns_409(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        first = _create_event(client, admin_headers, event_code="CODE-A").json()
        second = _create_event(client, admin_headers, event_code="CODE-B").json()

        conflict_payload = _event_payload(event_code=first["event_code"])
        response = client.put(
            f"/api/events/{second['id']}",
            json=conflict_payload,
            headers=admin_headers,
        )

        assert response.status_code == 409

    def test_regular_user_cannot_update_event_returns_403(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        created = _create_event(client, admin_headers, event_code="UPD-LOCK").json()

        response = client.put(
            f"/api/events/{created['id']}",
            json=_event_payload(event_code="UPD-LOCK", name="Hacked Name"),
            headers=user_headers,
        )

        assert response.status_code == 403

    def test_update_missing_event_returns_404(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        response = client.put(
            "/api/events/999999",
            json=_event_payload(event_code="NO-SUCH-EVENT"),
            headers=admin_headers,
        )

        assert response.status_code == 404


class TestEventDeletion:
    def test_admin_can_delete_event_returns_204(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        created = _create_event(client, admin_headers, event_code="DEL-001").json()

        delete_res = client.delete(
            f"/api/events/{created['id']}",
            headers=admin_headers,
        )
        assert delete_res.status_code == 204

        list_res = client.get("/api/events", headers=user_headers)
        assert list_res.status_code == 200
        assert all(e["id"] != created["id"] for e in list_res.json())

    def test_regular_user_cannot_delete_event_returns_403(
        self,
        client: TestClient,
        admin_headers: dict[str, str],
        user_headers: dict[str, str],
    ) -> None:
        created = _create_event(client, admin_headers, event_code="DEL-LOCK").json()

        response = client.delete(
            f"/api/events/{created['id']}",
            headers=user_headers,
        )

        assert response.status_code == 403

    def test_delete_missing_event_returns_404(
        self, client: TestClient, admin_headers: dict[str, str]
    ) -> None:
        response = client.delete("/api/events/999999", headers=admin_headers)
        assert response.status_code == 404
