import { useEffect, useState } from "react";
import AdminPanel from "./components/AdminPanel";
import AuthPage from "./components/AuthPage";
import EventsDashboard from "./components/EventsDashboard";
import MyBookings from "./components/MyBookings";
import Navbar from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";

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
        {activeView === "events" && <EventsDashboard />}
        {activeView === "bookings" && <MyBookings />}
        {activeView === "admin" && isAdmin && <AdminPanel />}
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