import axios from "axios";

const api = axios.create({
  baseURL: "/api"
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("chalo-user-token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the server says the rider's token is missing, expired or unknown, the session is over: drop the token and
// tell the app, so the rider is sent to log in again instead of seeing a raw "Authorization token is required".
const SESSION_ENDED = /authorization token is required|invalid or expired token|user not found/i;
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || "";
    if (status === 401 && SESSION_ENDED.test(message)) {
      try {
        localStorage.removeItem("chalo-user-token");
        sessionStorage.setItem("chalo-session-ended", "1");
      } catch {
        /* storage can be unavailable */
      }
      window.dispatchEvent(new Event("chalo-session-ended"));
      error.sessionEnded = true;
    }
    return Promise.reject(error);
  }
);

export default api;
