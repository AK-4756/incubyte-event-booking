# EventPass — Event Ticket Booking System

A full-stack Event Ticket Booking System built using strict **Test-Driven Development (Red-Green-Refactor)** and **SOLID** architectural principles.

## Architecture & Tech Stack

- **Backend (`backend/`)**: Python 3.12, FastAPI, SQLAlchemy 2.0, file-backed SQLite (`sqlite:///./events.db`), PyJWT, Passlib (`bcrypt`), Pydantic v2, and `pytest`.
  - Clean layered separation: `routers/` (HTTP transport) -> `services/` (business rules) -> `models/` (SQLAlchemy ORM), with `schemas/` (Pydantic validation) and `dependencies/` (JWT & RBAC guards).
- **Frontend (`frontend/`)**: React 18, Vite, and Tailwind CSS (dark theme) with centralized Bearer-token fetch handling and role-aware navigation.
- **CI (`.github/workflows/ci.yml`)**: Automated `pytest` suite running on push and pull requests.

## Quickstart

### 1. Backend Setup

~~~bash
cd backend
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
~~~

Run the full test suite (52 tests across Auth, Events, and Bookings):

~~~bash
python -m pytest -v
~~~

Seed demo users and sample events (idempotent — safe to re-run):

~~~bash
python seed.py
~~~

Start the FastAPI server (`http://localhost:8000`, Swagger UI at `http://localhost:8000/docs`):

~~~bash
uvicorn app.main:app --reload
~~~

### 2. Frontend Setup

In a separate terminal:

~~~bash
cd frontend
npm install
npm run dev
~~~

Open `http://localhost:5173`.

## Demo Credentials

Created automatically by `backend/seed.py`:

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@events.com` | `Admin123!` | Events Dashboard, My Bookings, Admin Panel (Event CRUD + Add Seats) |
| **User** | `user@events.com` | `User123!` | Events Dashboard, Ticket Booking, My Bookings (View & Cancel) |

## API Endpoints

### Authentication

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user or admin account (`201`) |
| `POST` | `/api/auth/login` | Public | Authenticate credentials and return JWT Bearer token (`200`) |
| `GET` | `/api/auth/me` | Bearer | Return the currently authenticated user profile (`200`) |

### Events

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Bearer | List upcoming events (`date_time > now`) |
| `GET` | `/api/events/search` | Bearer | Filter events by `name`, `venue`, `category`, `start_date`, `end_date`, `min_price`, `max_price` |
| `POST` | `/api/events` | Admin | Create a new event with unique `event_code` (`201`) |
| `PUT` | `/api/events/{event_id}` | Admin | Update an existing event (`200`) |
| `DELETE` | `/api/events/{event_id}` | Admin | Delete an event (`204`) |

### Bookings & Seat Management

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/events/{event_id}/book` | Bearer | Book tickets, snapshot `total_price`, and deduct `seats_available` (`201`) |
| `POST` | `/api/events/{event_id}/add-seats` | Admin | Add seat capacity to an event (`200`) |
| `GET` | `/api/bookings/me` | Bearer | List bookings owned by the authenticated user (`200`) |
| `POST` | `/api/bookings/{booking_id}/cancel` | Bearer | Cancel an upcoming confirmed booking and restore seats (`200`) |

## TDD & Development Workflow

Every backend module was built strictly Red-before-Green with isolated per-test SQLite databases (`tmp_path` fixtures):

1. **Auth (Red -> Green)**: Failing tests in `tests/test_auth.py` committed before implementing JWT, bcrypt hashing, and RBAC dependencies.
2. **Events (Red -> Green)**: Failing tests in `tests/test_events.py` committed before implementing CRUD, UTC-normalized upcoming filters, and multi-parameter search.
3. **Bookings & Seats (Red -> Green)**: Failing tests in `tests/test_bookings.py` committed before implementing atomic seat deduction, price snapshots, ownership checks, and cancellation refunds.
4. **Frontend Integration**: Built on top of the verified API contract with React Context auth, live seat updates, and role-gated Admin controls.

AI assistance was used interactively across design, test authoring, and implementation reviews while maintaining human-verified commits at every Red and Green milestone.

## My AI Usage

### AI Tools Used
- **Google Gemini:** Used as an interactive pair-programming collaborator for architecture planning, TDD test authoring, implementation, and debugging.

### How AI Was Applied
- **Architecture & Scaffolding:** Structured the layered FastAPI backend (`routers` -> `services` -> `models`) and React + Vite + Tailwind CSS frontend.
- **Test-Driven Development (Red-Green-Refactor):** Wrote failing `pytest` suites for Auth, Events, and Bookings first (Red commits), then implemented the service and router layers to pass all 52 tests (Green commits).
- **Frontend & Verification:** Built the Events Dashboard, multi-filter search, My Bookings cancellation flow, and Admin Panel, and verified edge cases end-to-end.

### Reflection on Impact
AI accelerated boilerplate generation and helped identify edge cases early in the Red phase (such as fractional ticket quantities, double-cancellation prevention, and UTC datetime handling). Maintaining strict human verification—running `pytest` before and after every milestone, reviewing every diff, and smoke-testing both User and Admin flows—ensured every requirement was met cleanly.