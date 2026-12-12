import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../api/client";

function formatDateTime(isoString) {
  if (!isoString) return "N/A";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoString));
}

function formatPrice(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function isUpcoming(isoString) {
  if (!isoString) return false;
  return new Date(isoString).getTime() > Date.now();
}

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [cancellingId, setCancellingId] = useState(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/bookings/me");
      setBookings(data);
    } catch (err) {
      setError(err.message || "Failed to load your bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancelBooking = async (booking) => {
    const eventName = booking.event?.name || `Event #${booking.event_id}`;
    const confirmed = window.confirm(
      `Cancel your booking for "${eventName}" (${booking.tickets} ticket${booking.tickets === 1 ? "" : "s"})? Your seats will be released.`
    );
    if (!confirmed) return;

    setError("");
    setSuccessMessage("");
    setCancellingId(booking.id);

    try {
      const updated = await apiRequest(`/bookings/${booking.id}/cancel`, {
        method: "POST",
      });
      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, status: updated.status } : item
        )
      );
      setSuccessMessage(`Booking #${booking.id} for "${eventName}" cancelled.`);
    } catch (err) {
      setError(err.message || "Could not cancel booking.");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track your ticket reservations, total paid snapshots, and cancellations.
          </p>
        </div>
        <button
          type="button"
          onClick={loadBookings}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
        >
          Refresh
        </button>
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

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <div className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          Loading your bookings...
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <p className="text-base font-medium text-slate-200">
            You have no bookings yet.
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Head to the Events Dashboard to reserve your first tickets.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === "confirmed";
            const canCancel = isConfirmed && isUpcoming(booking.event?.date_time);
            const isCancelling = cancellingId === booking.id;

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-md sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-500">
                      Booking #{booking.id}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        isConfirmed
                          ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                          : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                      }`}
                    >
                      {booking.status}
                    </span>
                    {booking.event?.event_code && (
                      <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-400">
                        {booking.event.event_code}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold text-white">
                    {booking.event?.name || `Event #${booking.event_id}`}
                  </h2>

                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-400">
                    <span>
                      <strong className="font-medium text-slate-300">
                        Venue:
                      </strong>{" "}
                      {booking.event?.venue || "Unavailable"}
                    </span>
                    <span>
                      <strong className="font-medium text-slate-300">
                        Event Date:
                      </strong>{" "}
                      {formatDateTime(booking.event?.date_time)}
                    </span>
                    <span>
                      <strong className="font-medium text-slate-300">
                        Booked On:
                      </strong>{" "}
                      {formatDateTime(booking.booked_at)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-row items-center justify-between gap-4 border-t border-slate-800 pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="sm:text-right">
                    <p className="text-xs text-slate-400">
                      {booking.tickets} ticket{booking.tickets === 1 ? "" : "s"}
                    </p>
                    <p className="text-lg font-bold text-indigo-300">
                      {formatPrice(booking.total_price)}
                    </p>
                  </div>

                  {canCancel ? (
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => handleCancelBooking(booking)}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isCancelling ? "Cancelling..." : "Cancel Booking"}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {isConfirmed ? "Event already started" : "Cancelled"}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}