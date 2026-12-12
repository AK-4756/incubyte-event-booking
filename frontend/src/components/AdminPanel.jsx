import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../api/client";

const CATEGORIES = ["concert", "conference", "sports", "theatre"];

const EMPTY_FORM = {
  event_code: "",
  name: "",
  venue: "",
  category: "concert",
  date_time: "",
  ticket_price: "",
  seats_available: "",
};

function parseUtcDate(isoString) {
  if (!isoString) return null;
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/i.test(isoString);
  return new Date(hasTz ? isoString : `${isoString}Z`);
}

function toDateTimeLocalValue(isoString) {
  const date = parseUtcDate(isoString);
  if (!date || Number.isNaN(date.getTime())) return "";
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateTime(isoString) {
  const date = parseUtcDate(isoString);
  if (!date || Number.isNaN(date.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatPrice(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

export default function AdminPanel() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [seatInputs, setSeatInputs] = useState({});
  const [addingSeatsId, setAddingSeatsId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadAllEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/events/search");
      setEvents(data);
    } catch (err) {
      setError(err.message || "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllEvents();
  }, [loadAllEvents]);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleStartEdit = (event) => {
    setError("");
    setSuccessMessage("");
    setEditingId(event.id);
    setForm({
      event_code: event.event_code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      date_time: toDateTimeLocalValue(event.date_time),
      ticket_price: String(event.ticket_price),
      seats_available: String(event.seats_available),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    const parsedDate = new Date(form.date_time);
    if (Number.isNaN(parsedDate.getTime())) {
      setError("Please enter a valid date and time.");
      return;
    }

    const ticketPrice = Number.parseFloat(form.ticket_price);
    const seatsAvailable = Number.parseInt(form.seats_available, 10);

    if (Number.isNaN(ticketPrice) || ticketPrice < 0) {
      setError("Ticket price must be 0 or greater.");
      return;
    }

    if (!Number.isInteger(seatsAvailable) || seatsAvailable < 0) {
      setError("Available seats must be a non-negative whole number.");
      return;
    }

    const payload = {
      event_code: form.event_code.trim(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category,
      date_time: parsedDate.toISOString(),
      ticket_price: ticketPrice,
      seats_available: seatsAvailable,
    };

    setSubmitting(true);
    try {
      if (editingId !== null) {
        const updated = await apiRequest(`/events/${editingId}`, {
          method: "PUT",
          body: payload,
        });
        setEvents((prev) =>
          prev.map((item) => (item.id === editingId ? updated : item))
        );
        setSuccessMessage(`Event "${updated.name}" updated successfully.`);
      } else {
        const created = await apiRequest("/events", {
          method: "POST",
          body: payload,
        });
        setEvents((prev) => [created, ...prev]);
        setSuccessMessage(`Event "${created.name}" created successfully.`);
      }
      resetForm();
    } catch (err) {
      setError(err.message || "Could not save event.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSeats = async (event) => {
    setError("");
    setSuccessMessage("");

    const rawSeats = seatInputs[event.id] ?? "";
    const seats = Number(rawSeats);

    if (!Number.isInteger(seats) || seats <= 0) {
      setError("Enter a positive whole number of seats to add.");
      return;
    }

    setAddingSeatsId(event.id);
    try {
      const updated = await apiRequest(`/events/${event.id}/add-seats`, {
        method: "POST",
        body: { seats },
      });
      setEvents((prev) =>
        prev.map((item) => (item.id === event.id ? updated : item))
      );
      setSeatInputs((prev) => ({ ...prev, [event.id]: "" }));
      setSuccessMessage(
        `Added ${seats} seat(s) to "${event.name}". Available seats: ${updated.seats_available}.`
      );
    } catch (err) {
      setError(err.message || "Failed to add seats.");
    } finally {
      setAddingSeatsId(null);
    }
  };

  const handleDeleteEvent = async (event) => {
    const confirmed = window.confirm(
      `Delete event "${event.name}" (${event.event_code})? This action cannot be undone.`
    );
    if (!confirmed) return;

    setError("");
    setSuccessMessage("");
    setDeletingId(event.id);

    try {
      await apiRequest(`/events/${event.id}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((item) => item.id !== event.id));
      if (editingId === event.id) {
        resetForm();
      }
      setSuccessMessage(`Event "${event.name}" deleted.`);
    } catch (err) {
      setError(err.message || "Failed to delete event.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Admin Panel
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Create new events, update details, manage seat capacity, or remove
            listings.
          </p>
        </div>
        <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300">
          {events.length} total event{events.length === 1 ? "" : "s"}
        </span>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage("")}
            className="text-xs font-semibold text-emerald-200 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">
            {editingId !== null
              ? `Edit Event #${editingId}`
              : "Create New Event"}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="admin-event-code"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Event Code
              </label>
              <input
                id="admin-event-code"
                type="text"
                required
                value={form.event_code}
                onChange={(e) =>
                  handleFieldChange("event_code", e.target.value)
                }
                placeholder="e.g. CONC-2027-06"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-name"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Event Name
              </label>
              <input
                id="admin-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => handleFieldChange("name", e.target.value)}
                placeholder="e.g. Summer Jazz Festival"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-venue"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Venue
              </label>
              <input
                id="admin-venue"
                type="text"
                required
                value={form.venue}
                onChange={(e) => handleFieldChange("venue", e.target.value)}
                placeholder="e.g. Grand Arena"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-category"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Category
              </label>
              <select
                id="admin-category"
                value={form.category}
                onChange={(e) => handleFieldChange("category", e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="admin-date-time"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Date &amp; Time
              </label>
              <input
                id="admin-date-time"
                type="datetime-local"
                required
                value={form.date_time}
                onChange={(e) => handleFieldChange("date_time", e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-ticket-price"
                  className="mb-1 block text-xs font-medium text-slate-400"
                >
                  Price ($)
                </label>
                <input
                  id="admin-ticket-price"
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={form.ticket_price}
                  onChange={(e) =>
                    handleFieldChange("ticket_price", e.target.value)
                  }
                  placeholder="49.99"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-seats"
                  className="mb-1 block text-xs font-medium text-slate-400"
                >
                  Seats
                </label>
                <input
                  id="admin-seats"
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={form.seats_available}
                  onChange={(e) =>
                    handleFieldChange("seats_available", e.target.value)
                  }
                  placeholder="100"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : editingId !== null
                  ? "Update Event"
                  : "Create Event"}
            </button>
            {editingId !== null && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Manage Events</h2>
          <button
            type="button"
            onClick={loadAllEvents}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            Refresh List
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-400">
            <div className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
            Loading events...
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            No events found. Create one using the form above.
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((event) => {
              const isPast =
                parseUtcDate(event.date_time)?.getTime() <= Date.now();
              const isEditing = editingId === event.id;
              const isAdding = addingSeatsId === event.id;
              const isDeleting = deletingId === event.id;

              return (
                <article
                  key={event.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-slate-900 p-5 lg:flex-row lg:items-center ${
                    isEditing
                      ? "border-indigo-500/70 ring-1 ring-indigo-500/40"
                      : "border-slate-800"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-300">
                        {event.event_code}
                      </span>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-300">
                        {event.category}
                      </span>
                      {isPast && (
                        <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-xs font-medium text-slate-400">
                          Past
                        </span>
                      )}
                      {event.seats_available === 0 ? (
                        <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                          Sold Out (0)
                        </span>
                      ) : (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          {event.seats_available} seats
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-semibold text-white">
                      {event.name}
                    </h3>

                    <p className="text-sm text-slate-400">
                      {event.venue} • {formatDateTime(event.date_time)} •{" "}
                      <span className="font-semibold text-indigo-300">
                        {formatPrice(event.ticket_price)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-800 pt-3 lg:border-t-0 lg:pt-0">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        aria-label={`Add seats for ${event.name}`}
                        placeholder="+ Seats"
                        value={seatInputs[event.id] ?? ""}
                        onChange={(e) =>
                          setSeatInputs((prev) => ({
                            ...prev,
                            [event.id]: e.target.value,
                          }))
                        }
                        className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={() => handleAddSeats(event)}
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isAdding ? "Adding..." : "+ Add Seats"}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStartEdit(event)}
                      className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/20"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleDeleteEvent(event)}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isDeleting ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}