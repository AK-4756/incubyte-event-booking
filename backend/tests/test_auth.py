from collections.abc import Generator
from typing import Any

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient

from app.dependencies.auth import require_admin
from app.main import app
from app.models.user import User


@pytest.fixture(scope="module", autouse=True)
def register_admin_probe_route() -> Generator[None, None, None]:
    """Mount a temporary admin-guarded endpoint to test the RBAC dependency in isolation."""
    route_path = "/api/auth/_test-admin-only"

    if not any(getattr(r, "path", None) == route_path for r in app.routes):
        @app.get(route_path)
        def _admin_probe(current_admin: User = Depends(require_admin)) -> dict[str, str]:
            return {"email": current_admin.email, "role": current_admin.role}

    yield


def _register_user(
    client: TestClient,
    email: str,
    password: str,
    full_name: str = "Test User",
    role: str | None = None,
) -> Any:
    payload: dict[str, Any] = {
        "email": email,
        "password": password,
        "full_name": full_name,
    }
    if role is not None:
        payload["role"] = role
    return client.post("/api/auth/register", json=payload)


def _login_user(client: TestClient, email: str, password: str) -> Any:
    return client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )


class TestAuthRegistration:
    def test_register_valid_user_returns_201_and_hides_password(
        self, client: TestClient
    ) -> None:
        response = _register_user(
            client,
            email="alice@example.com",
            password="StrongPassword123!",
            full_name="Alice Patel",
        )

        assert response.status_code == 201
        data = response.json()
        assert data["id"] is not None
        assert data["email"] == "alice@example.com"
        assert data["full_name"] == "Alice Patel"
        assert data["role"] == "user"
        assert "password" not in data
        assert "hashed_password" not in data

    def test_register_admin_role_succeeds(self, client: TestClient) -> None:
        response = _register_user(
            client,
            email="admin@example.com",
            password="AdminPassword123!",
            full_name="System Admin",
            role="admin",
        )

        assert response.status_code == 201
        data = response.json()
        assert data["email"] == "admin@example.com"
        assert data["role"] == "admin"

    def test_register_duplicate_email_returns_409(self, client: TestClient) -> None:
        first = _register_user(
            client,
            email="duplicate@example.com",
            password="Password123!",
        )
        assert first.status_code == 201

        second = _register_user(
            client,
            email="duplicate@example.com",
            password="AnotherPassword123!",
        )
        assert second.status_code == 409


class TestAuthLogin:
    def test_login_valid_credentials_returns_jwt_access_token(
        self, client: TestClient
    ) -> None:
        _register_user(
            client,
            email="bob@example.com",
            password="CorrectPassword123!",
        )

        response = _login_user(
            client,
            email="bob@example.com",
            password="CorrectPassword123!",
        )

        assert response.status_code == 200
        data = response.json()
        assert data["token_type"] == "bearer"
        assert isinstance(data["access_token"], str)
        assert len(data["access_token"].split(".")) == 3

    def test_login_wrong_password_returns_401(self, client: TestClient) -> None:
        _register_user(
            client,
            email="charlie@example.com",
            password="CorrectPassword123!",
        )

        response = _login_user(
            client,
            email="charlie@example.com",
            password="WrongPassword999!",
        )

        assert response.status_code == 401


class TestTokenVerificationAndRBAC:
    def test_missing_token_returns_401(self, client: TestClient) -> None:
        response = client.get("/api/auth/me")
        assert response.status_code == 401

    def test_invalid_token_returns_401(self, client: TestClient) -> None:
        response = client.get(
            "/api/auth/me",
            headers={"Authorization": "Bearer not.a.valid.jwt"},
        )
        assert response.status_code == 401

    def test_valid_token_returns_current_user(self, client: TestClient) -> None:
        _register_user(
            client,
            email="dana@example.com",
            password="DanaPassword123!",
            full_name="Dana Shah",
        )
        login_res = _login_user(
            client,
            email="dana@example.com",
            password="DanaPassword123!",
        )
        token = login_res.json()["access_token"]

        response = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["email"] == "dana@example.com"
        assert data["role"] == "user"

    def test_non_admin_blocked_on_admin_only_dependency_with_403(
        self, client: TestClient
    ) -> None:
        _register_user(
            client,
            email="regular@example.com",
            password="UserPassword123!",
            role="user",
        )
        token = _login_user(
            client,
            email="regular@example.com",
            password="UserPassword123!",
        ).json()["access_token"]

        response = client.get(
            "/api/auth/_test-admin-only",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code == 403

    def test_admin_allowed_on_admin_only_dependency(self, client: TestClient) -> None:
        _register_user(
            client,
            email="superadmin@example.com",
            password="AdminPassword123!",
            role="admin",
        )
        token = _login_user(
            client,
            email="superadmin@example.com",
            password="AdminPassword123!",
        ).json()["access_token"]

        response = client.get(
            "/api/auth/_test-admin-only",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code == 200
        assert response.json()["role"] == "admin"
