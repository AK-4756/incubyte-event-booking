import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../api/client";

const INITIAL_FILTERS = {
  name: "",
  venue: "",
  category: "",
  start_date: "",
  end_date: "",
  min_price: "",
  max_price: "",
};

const CATEGORIES = ["concert", "conference", "sports", "theatre"];

const CATEGORY_STYLES = {
  concert: "border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-300",
  conference: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  sports: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  theatre: "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

function formatDateTime(isoString) {
  if (!isoString) return "TBA";
  const date = new Date(isoString);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatPrice(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function hasActiveFilters(filters) {
  return Object.values(filters).some((value) => String(value).trim() !== "");
}

function buildSearchQuery(filters) {
  const params = new URLSearchParams();
  if (filters.name.trim()) params.set("name", filters.name.trim());
  if (filters.venue.trim()) params.set("venue", filters.venue.trim());
  if (filters.category) params.set("category", filters.category);
  if (filters.start_date) {
    params.set("start_date", `${filters.start_date}T00:00:00Z`);
  }
  if (filters.end_date) {
    params.set("end_date", `${filters.end_date}T23:59:59Z`);
  }
  if (filters.min_price !== "") params.set("min_price", filters.min_price);
  if (filters.max_price !== "") params.set("max_price", filters.max_price);
  return params.toString();
}

export default function EventsDashboard() {
  const [events, setEvents] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [ticketCounts, setTicketCounts] = useState({});
  const [bookingEventId, setBookingEventId] = useState(null);

  const loadEvents = useCallback(async (activeFilters = INITIAL_FILTERS) => {
    setLoading(true);
    setError("");
    try {
      const path = hasActiveFilters(activeFilters)
        ? `/events/search?${buildSearchQuery(activeFilters)}`
        : "/events";
      const data = await apiRequest(path);
      setEvents(data);
    } catch (err) {
      setError(err.message || "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents(INITIAL_FILTERS);
  }, [loadEvents]);

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSuccessMessage("");
    loadEvents(filters);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setSuccessMessage("");
    loadEvents(INITIAL_FILTERS);
  };

  const getTicketCount = (eventId) => ticketCounts[eventId] ?? 1;

  const handleTicketCountChange = (eventId, rawValue, maxSeats) => {
    if (rawValue === "") {
      setTicketCounts((prev) => ({ ...prev, [eventId]: "" }));
      return;
    }
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(1, Math.min(parsed, Math.max(1, maxSeats)));
    setTicketCounts((prev) => ({ ...prev, [eventId]: clamped }));
  };

  const handleBookTickets = async (event) => {
    setError("");
    setSuccessMessage("");

    const rawCount = getTicketCount(event.id);
    const tickets = Number.parseInt(rawCount, 10);

    if (!Number.isInteger(tickets) || tickets < 1) {
      setError("Please enter a valid whole number of tickets (at least 1).");
      return;
    }

    if (tickets > event.seats_available) {
      setError(`Only ${event.seats_available} seat(s) left for ${event.name}.`);
      return;
    }

    setBookingEventId(event.id);
    try {
      const booking = await apiRequest(`/events/${event.id}/book`, {
        method: "POST",
        body: { tickets },
      });

      const remainingSeats = Math.max(0, event.seats_available - tickets);
      setEvents((prev) =>
        prev.map((item) =>
          item.id === event.id
            ? { ...item, seats_available: remainingSeats }
            : item
        )
      );
      setTicketCounts((prev) => ({
        ...prev,
        [event.id]: remainingSeats > 0 ? 1 : 0,
      }));
      setSuccessMessage(
        `Booked ${booking.tickets} ticket(s) for "${event.name}" — Total paid: ${formatPrice(booking.total_price)}.`
      );
    } catch (err) {
      setError(err.message || "Could not complete booking.");
    } finally {
      setBookingEventId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Upcoming Events
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Search live availability and book tickets instantly.
          </p>
        </div>
        <span className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300">
          {events.length} event{events.length === 1 ? "" : "s"} shown
        </span>
      </div>

      {/* Multi-filter Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="filter-name"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name}
              onChange={(e) => handleFilterChange("name", e.target.value)}
              placeholder="e.g. Synthwave, Summit"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="filter-venue"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue}
              onChange={(e) => handleFilterChange("venue", e.target.value)}
              placeholder="e.g. Stadium, Arena"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="filter-category"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category}
              onChange={(e) => handleFilterChange("category", e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filter-min-price"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Min Price ($)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.min_price}
                onChange={(e) =>
                  handleFilterChange("min_price", e.target.value)
                }
                placeholder="0"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label
                htmlFor="filter-max-price"
                className="mb-1 block text-xs font-medium text-slate-400"
              >
                Max Price ($)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.max_price}
                onChange={(e) =>
                  handleFilterChange("max_price", e.target.value)
                }
                placeholder="500"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-start-date"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              Start Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.start_date}
              onChange={(e) => handleFilterChange("start_date", e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="filter-end-date"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              End Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.end_date}
              onChange={(e) => handleFilterChange("end_date", e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Apply Filters
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </form>

      {/* Status Banners */}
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

      {/* Event Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <div className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <p className="text-base font-medium text-slate-200">
            No events match your criteria.
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Try widening your filters or resetting the search bar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const isSoldOut = event.seats_available === 0;
            const isBooking = bookingEventId === event.id;
            const rawQty = getTicketCount(event.id);
            const numericQty = Number.parseInt(rawQty, 10) || 0;
            const previewTotal = numericQty * event.ticket_price;
            const categoryClass =
              CATEGORY_STYLES[event.category?.toLowerCase()] ||
              "border-slate-700 bg-slate-800 text-slate-300";

            return (
              <article
                key={event.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg transition hover:border-slate-700"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-300">
                      {event.event_code}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${categoryClass}`}
                    >
                      {event.category}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-white">
                    {event.name}
                  </h2>

                  <dl className="mt-3 space-y-1.5 text-sm text-slate-400">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Venue</dt>
                      <dd className="text-right font-medium text-slate-200">
                        {event.venue}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Date &amp; Time</dt>
                      <dd className="text-right text-slate-200">
                        {formatDateTime(event.date_time)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Ticket Price</dt>
                      <dd className="font-semibold text-indigo-300">
                        {formatPrice(event.ticket_price)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <dt className="text-slate-500">Availability</dt>
                      <dd>
                        {isSoldOut ? (
                          <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                            Sold Out
                          </span>
                        ) : (
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                            {event.seats_available} seats left
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Inline Booking Controls */}
                <div className="mt-5 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`tickets-${event.id}`}
                        className="text-xs font-medium text-slate-400"
                      >
                        Tickets
                      </label>
                      <input
                        id={`tickets-${event.id}`}
                        type="number"
                        min={1}
                        max={event.seats_available}
                        disabled={isSoldOut || isBooking}
                        value={isSoldOut ? 0 : rawQty}
                        onChange={(e) =>
                          handleTicketCountChange(
                            event.id,
                            e.target.value,
                            event.seats_available
                          )
                        }
                        className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-center text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Total</p>
                      <p className="text-sm font-semibold text-white">
                        {isSoldOut ? "$0.00" : formatPrice(previewTotal)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSoldOut || isBooking}
                    onClick={() => handleBookTickets(event)}
                    className="mt-3 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {isSoldOut
                      ? "Sold Out"
                      : isBooking
                        ? "Booking..."
                        : "Book Tickets"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}