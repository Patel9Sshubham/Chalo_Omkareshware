import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("chalo-user-token");
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .get("/auth/me")
      .then((response) => setUser(response.data.user))
      .catch(() => {
        localStorage.removeItem("chalo-user-token");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  // The session can end outside this component: the API reports a bad token, or the rider logs out in another tab.
  useEffect(() => {
    const ended = () => setUser(null);
    const onStorage = (event) => {
      if (event.key !== "chalo-user-token") return;
      if (!event.newValue) setUser(null);
    };
    window.addEventListener("chalo-session-ended", ended);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("chalo-session-ended", ended);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const login = async (credentials) => {
    const { data } = await api.post("/auth/login", credentials);
    localStorage.setItem("chalo-user-token", data.token);
    sessionStorage.removeItem("chalo-session-ended");
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post("/auth/register", payload);
    localStorage.setItem("chalo-user-token", data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("chalo-user-token");
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, login, register, logout, setUser }}>{loading ? null : children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
