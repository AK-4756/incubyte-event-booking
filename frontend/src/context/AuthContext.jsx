import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiRequest, getStoredToken, setStoredToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  const fetchCurrentUser = useCallback(async () => {
    try {
      const profile = await apiRequest("/auth/me");
      setUser(profile);
      return profile;
    } catch {
      setStoredToken(null);
      setToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      await fetchCurrentUser();
      if (active) {
        setLoading(false);
      }
    }

    hydrate();
    return () => {
      active = false;
    };
  }, [token, fetchCurrentUser]);

  const login = useCallback(
    async (email, password) => {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: { email, password },
        skipAuth: true,
      });
      setStoredToken(data.access_token);
      setToken(data.access_token);
      const profile = await fetchCurrentUser();
      return profile;
    },
    [fetchCurrentUser]
  );

  const register = useCallback(
    async ({ email, password, full_name, role = "user" }) => {
      await apiRequest("/auth/register", {
        method: "POST",
        body: { email, password, full_name, role },
        skipAuth: true,
      });
      return login(email, password);
    },
    [login]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === "admin",
      login,
      register,
      logout,
    }),
    [user, token, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return context;
}
