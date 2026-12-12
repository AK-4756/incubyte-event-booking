import { useAuth } from "../context/AuthContext";

export default function Navbar({ activeView, onSelectView }) {
  const { user, isAdmin, logout } = useAuth();

  const navItems = [
    { id: "events", label: "Events Dashboard" },
    { id: "bookings", label: "My Bookings" },
    ...(isAdmin ? [{ id: "admin", label: "Admin Panel" }] : []),
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white shadow-sm">
            EP
          </div>
          <div>
            <span className="text-lg font-semibold tracking-tight text-white">
              EventPass
            </span>
            <span className="ml-2 hidden rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-400 sm:inline">
              Ticket Booking
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-lg bg-slate-950/70 p-1 border border-slate-800">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-100">
              {user?.full_name}
            </p>
            <p className="text-xs text-slate-400">{user?.email}</p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
              isAdmin
                ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
            }`}
          >
            {user?.role}
          </span>
          <button
            type="button"
            onClick={logout}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-300"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
