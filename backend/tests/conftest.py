from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base, get_db
from app.main import app


@pytest.fixture(scope="function")
def db_session(tmp_path: Path) -> Generator[Session, None, None]:
    """Provide an isolated file-backed SQLite session per test."""
    test_db_path = tmp_path / "test_events.db"
    database_url = f"sqlite:///{test_db_path}"

    engine = create_engine(
        database_url,
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )

    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture(scope="function")
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated test database."""

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def _register_and_get_headers(
    client: TestClient,
    email: str,
    password: str,
    full_name: str,
    role: str,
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


@pytest.fixture(scope="function")
def admin_headers(client: TestClient) -> dict[str, str]:
    """Authorization headers for a freshly registered admin user."""
    return _register_and_get_headers(
        client,
        email="events-admin@example.com",
        password="AdminPassword123!",
        full_name="Events Admin",
        role="admin",
    )


@pytest.fixture(scope="function")
def user_headers(client: TestClient) -> dict[str, str]:
    """Authorization headers for a freshly registered regular user."""
    return _register_and_get_headers(
        client,
        email="events-user@example.com",
        password="UserPassword123!",
        full_name="Events User",
        role="user",
    )
