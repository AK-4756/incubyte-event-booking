import { useEffect, useState } from "react";
import AuthPage from "./components/AuthPage";
import Navbar from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";

function PlaceholderSection({ title, description, badge }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8">
      <span className="inline-block rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
        {badge}
      </span>
      <h2 className="mt-4 text-2xl font-bold text-white">{title}</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate-400">{description}</p>
    </section>
  );
}

function AppContent() {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const [activeView, setActiveView] = useState("events");

  useEffect(() => {
    if (activeView === "admin" && !isAdmin) {
      setActiveView("events");
    }
  }, [activeView, isAdmin]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <span className="text-sm font-medium">Restoring session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar activeView={activeView} onSelectView={setActiveView} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activeView === "events" && (
          <PlaceholderSection
            badge="Coming in Turn 8"
            title="Events Dashboard"
            description="Browse upcoming events, filter by name, venue, category, date range, or price, and book tickets in real time."
          />
        )}
        {activeView === "bookings" && (
          <PlaceholderSection
            badge="Coming in Turn 8"
            title="My Bookings"
            description="Review your confirmed and cancelled ticket reservations, total price snapshots, and cancel upcoming bookings."
          />
        )}
        {activeView === "admin" && isAdmin && (
          <PlaceholderSection
            badge="Coming in Turn 9"
            title="Admin Panel"
            description="Create, edit, and delete events, or add extra seat capacity directly to live events."
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
