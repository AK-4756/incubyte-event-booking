from datetime import datetime, timedelta, timezone

from sqlalchemy import select

import app.models  # noqa: F401 - ensures all SQLAlchemy models are registered
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.event import Event
from app.models.user import User


def _future_utc(days: int, hour: int = 19, minute: int = 0) -> datetime:
    target = datetime.now(timezone.utc) + timedelta(days=days)
    return target.replace(hour=hour, minute=minute, second=0, microsecond=0)


def seed_database() -> None:
    Base.metadata.create_all(bind=engine)

    demo_users = [
        {
            "email": "admin@events.com",
            "full_name": "Demo Admin",
            "password": "Admin123!",
            "role": "admin",
        },
        {
            "email": "user@events.com",
            "full_name": "Demo User",
            "password": "User123!",
            "role": "user",
        },
    ]

    demo_events = [
        {
            "event_code": "CONC-2027-01",
            "name": "Neon Pulse Synthwave Live",
            "venue": "Skyline Amphitheatre",
            "category": "concert",
            "date_time": _future_utc(days=7, hour=20),
            "ticket_price": 65.00,
            "seats_available": 120,
        },
        {
            "event_code": "CONF-2027-02",
            "name": "AI & Distributed Systems Summit",
            "venue": "Metro Tech Convention Center",
            "category": "conference",
            "date_time": _future_utc(days=14, hour=9, minute=30),
            "ticket_price": 149.00,
            "seats_available": 250,
        },
        {
            "event_code": "SPRT-2027-03",
            "name": "Premier T20 Night Clash",
            "venue": "National Cricket Stadium",
            "category": "sports",
            "date_time": _future_utc(days=21, hour=19, minute=30),
            "ticket_price": 85.50,
            "seats_available": 40,
        },
        {
            "event_code": "THTR-2027-04",
            "name": "The Glass Menagerie Revival",
            "venue": "Royal Grand Playhouse",
            "category": "theatre",
            "date_time": _future_utc(days=28, hour=18, minute=30),
            "ticket_price": 55.00,
            "seats_available": 60,
        },
        {
            "event_code": "CONC-2027-05",
            "name": "Acoustic Unplugged: Sold-Out Special",
            "venue": "Velvet Room Lounge",
            "category": "concert",
            "date_time": _future_utc(days=10, hour=21),
            "ticket_price": 95.00,
            "seats_available": 0,
        },
    ]

    db = SessionLocal()
    try:
        users_created = 0
        for item in demo_users:
            existing = db.scalar(select(User).where(User.email == item["email"]))
            if existing is None:
                db.add(
                    User(
                        email=item["email"],
                        full_name=item["full_name"],
                        hashed_password=hash_password(item["password"]),
                        role=item["role"],
                    )
                )
                users_created += 1

        events_created = 0
        for item in demo_events:
            existing = db.scalar(
                select(Event).where(Event.event_code == item["event_code"])
            )
            if existing is None:
                db.add(Event(**item))
                events_created += 1

        db.commit()
        print(
            f"Seed complete: {users_created} user(s) added, "
            f"{events_created} event(s) added."
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
