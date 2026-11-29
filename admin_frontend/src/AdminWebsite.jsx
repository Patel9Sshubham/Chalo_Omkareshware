import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import api from "./api/client";
import { useAdminAuth } from "./context/AdminAuthContext";

/**
 * Every media reference is resolved to a same-origin path so it travels through
 * the Vite proxy in development and through the reverse proxy in production.
 * Absolute `http://127.0.0.1:4001/...` values written by older builds only ever
 * worked on the machine that performed the upload, so they are rewritten here.
 */
function resolveMediaSrc(src = "") {
  const text = String(src || "").trim();
  if (!text) return "";
  if (text.startsWith("/api/media/")) return text;
  if (/^(data:|blob:)/i.test(text)) return text;

  if (/^https?:/i.test(text)) {
    try {
      const parsed = new URL(text);
      if (parsed.pathname.startsWith("/api/media/")) return parsed.pathname;
      if (parsed.pathname.startsWith("/uploads/")) return parsed.pathname;
    } catch {
      return text;
    }
    return text;
  }

  if (text.startsWith("uploads/")) return `/${text}`;
  if (text.startsWith("/uploads/")) return text;
  if (text.startsWith("/images/")) return "";
  return text;
}

function pickBestMediaSrc(values = []) {
  const normalized = values.flat().map((value) => resolveMediaSrc(value)).filter(Boolean);
  return normalized[0] || "";
}

function MediaThumb({ src, alt, emptyLabel = "No image found", className = "" }) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaSrc(src);

  if (!resolved || failed) {
    return <div className={`listing-thumb listing-thumb-placeholder ${className}`.trim()}>{emptyLabel}</div>;
  }

  return (
    <img
      className={`listing-thumb ${className}`.trim()}
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function getApiErrorMessage(error, fallback) {
  const data = error?.response?.data;
  if (typeof data === "string" && data.trim()) {
    return data;
  }
  if (data?.message) {
    return data.message;
  }
  return error?.message || fallback;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Unable to read file."));
    reader.readAsDataURL(file);
  });
}

async function uploadImageToServer(file, prefix) {
  const dataUrl = await readFileAsDataUrl(file);
  const { data } = await api.post("/admin/uploads/image", {
    dataUrl,
    filename: `${prefix}-${file.name || "image"}`
  });
  return data.url;
}

function ListingSection({ title, description, children }) {
  return (
    <section className="listing-section-block">
      <div className="listing-section-head">
        <div>
          <h4>{title}</h4>
          {description ? <p>{description}</p> : null}
        </div>
      </div>
      <div className="listing-section-grid">{children}</div>
    </section>
  );
}

function ListingField({ label, children, wide = false, help }) {
  return (
    <label className={`listing-form-field ${wide ? "wide" : ""}`}>
      <span>{label}</span>
      {children}
      {help ? <small>{help}</small> : null}
    </label>
  );
}


const NAV_ICONS = {
  "/dashboard": "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  "/bookings": "M4 7h16M4 12h16M4 17h10",
  "/tables": "M4 10h16M6 10v9M18 10v9M3 10l2-5h14l2 5",
  "/payments": "M3 7h18v10H3zM3 11h18M7 15h3",
  "/pricing": "M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 2.6 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3",
  "/users": "M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 19v-1a3 3 0 0 0-2-2.8",
  "/drivers": "M5 16l1.5-5h11L19 16M5 16h14v3H5zM8 19v1.5M16 19v1.5M7 12.5h10",
  "/applications": "M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6",
  "/tickets": "M4 6h16v10H9l-5 4zM8 10h8",
  "/listings": "M4 5h16v4H4zM4 11h16v4H4zM4 17h16v2H4z",
  "/messages": "M3 6h18v12H3zM3 7l9 7 9-7",
  "/settings": "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.7a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2"
};

const NAV_GROUPS = [
  { title: "Overview", items: [["/dashboard", "Dashboard"]] },
  { title: "Rides and money", items: [["/bookings", "Bookings"], ["/tables", "Table Bookings"], ["/payments", "Payments"], ["/pricing", "Price Management"]] },
  { title: "People", items: [["/users", "Users"], ["/drivers", "Drivers"], ["/applications", "Business Applications"], ["/tickets", "Support Tickets"]] },
  { title: "Content", items: [["/listings", "Listings"]] },
  { title: "System", items: [["/messages", "Message Outbox"], ["/settings", "Settings"]] }
];

function NavIcon({ path }) {
  return (
    <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function Shell({ children }) {
  const { user, logout } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canGoBack = typeof window !== "undefined" && window.history.length > 1;

  const goBack = () => {
    if (canGoBack) {
      navigate(-1);
      return;
    }
    navigate("/dashboard");
  };

  const pageTitleMap = {
    "/dashboard": "Dashboard",
    "/pricing": "Price Management",
    "/users": "Users",
    "/drivers": "Drivers",
    "/applications": "Business Applications",
    "/bookings": "Bookings",
    "/tables": "Table Bookings",
    "/payments": "Payments",
    "/messages": "Message Outbox",
    "/tickets": "Support Tickets",
    "/listings": "Listings",
    "/settings": "Settings"
  };
  const pageTitle = pageTitleMap[location.pathname] || "Admin";

  return (
    <div className="website-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark">CO</div>
          <div>
            <h1>Admin Website</h1>
            <p>Chalo Omkareshwar</p>
          </div>
        </div>
        {user ? (
          <>
            <div className="admin-chip">{user.email}</div>
            <div className="admin-profile-mini">
              {user.avatar ? <img src={resolveMediaSrc(user.avatar)} alt={user.name || "Admin"} /> : <span>{(user.name || "AD").slice(0, 2).toUpperCase()}</span>}
              <div>
                <strong>{user.name || "Admin"}</strong>
                <p>{user.phone || "No contact added"}</p>
              </div>
            </div>
          </>
        ) : null}
        <nav className="side-nav">
          {NAV_GROUPS.map((group) => (
            <div className="side-group" key={group.title}>
              <span className="side-group-title">{group.title}</span>
              {group.items.map(([path, label]) => (
                <NavLink key={path} to={path} className={({ isActive }) => (isActive ? "active" : undefined)}>
                  <NavIcon path={NAV_ICONS[path]} />
                  {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        {user ? (
          <button className="logout-button" onClick={logout}>
            Logout
          </button>
        ) : null}
      </aside>
      <main className="main-panel">
        <div className="admin-page-topbar">
          <button className="back-button" type="button" onClick={goBack}>
            Back
          </button>
          <div className="admin-page-title">
            <span className="eyebrow">Admin</span>
            <h2>{pageTitle}</h2>
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}

function StatCard({ label, value, tone }) {
  return (
    <article className={`stat-card ${tone || ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function LoginPage() {
  const auth = useAdminAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (auth.user) {
    return <Navigate to="/dashboard" replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    try {
      setLoading(true);
      setError("");
      await auth.login(form);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || "Admin login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-art" aria-hidden="true">
        <div className="login-art-inner">
          <div className="brand-mark">CO</div>
          <h2>Chalo Omkareshwar</h2>
          <p>One place to run rides, drivers, bookings, listings and payments for Omkareshwar.</p>
          <ul>
            <li>Approve drivers and business listings</li>
            <li>Control fares, commission and payments</li>
            <li>Answer support tickets and see every booking</li>
          </ul>
        </div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow">Secure access</span>
        <h2>Admin login</h2>
        <p>Sign in to manage users, drivers, bookings and platform content.</p>
        <label className="login-field">
          <span>Admin email</span>
          <input type="email" autoComplete="username" placeholder="admin@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="login-field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </label>
        <button className="action-button" type="submit" disabled={loading}>
          {loading ? "Signing in..." : "Login"}
        </button>
        {error ? <p className="error-text">{error}</p> : null}
      </form>
    </div>
  );
}

/** Offline payments: the QR code customers scan, with the UPI id shown next to it. */
function PaymentSettingsCard() {
  const [form, setForm] = useState({ qrEnabled: false, qrImageUrl: "", upiId: "", payeeName: "", instructions: "" });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/admin/settings/payment")
      .then(({ data }) => setForm({ ...form, ...data.settings }))
      .catch((err) => setError(getApiErrorMessage(err, "Unable to load payment settings.")))
      .finally(() => setLoading(false));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      setSaving(true);
      const { data } = await api.put("/admin/settings/payment", form);
      setForm({ ...form, ...data.settings });
      setMessage(data.message || "Payment settings saved.");
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to save payment settings."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="settings-card settings-payment-card" onSubmit={submit}>
      <div className="settings-card-head">
        <div>
          <span className="eyebrow">Payments</span>
          <h3>Scan &amp; pay QR code</h3>
          <p>
            Upload your own QR code. Customers see it after booking a ride or a table, pay with any UPI app and send you the
            transaction number. Cash stays available, and online payment shows as coming soon.
          </p>
        </div>
        {form.qrImageUrl ? <img className="settings-qr-preview" src={resolveMediaSrc(form.qrImageUrl)} alt="Payment QR code" /> : null}
      </div>

      <div className="settings-grid">
        <label className="settings-field settings-field-wide">
          <span>QR code image</span>
          <input
            className="settings-file"
            type="file"
            accept="image/*"
            disabled={uploading || loading}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                setUploading(true);
                setError("");
                const url = await uploadImageToServer(file, "payment-qr");
                setForm((current) => ({ ...current, qrImageUrl: url }));
                setMessage("QR code uploaded. Press Save payment settings to publish it.");
              } catch (err) {
                setError(getApiErrorMessage(err, "Unable to upload the QR code."));
              } finally {
                setUploading(false);
                e.target.value = "";
              }
            }}
          />
          <small>{uploading ? "Uploading..." : "PNG or JPG of the QR code exactly as your UPI app shows it."}</small>
        </label>
        <label className="settings-field">
          <span>UPI ID</span>
          <input
            className="settings-input"
            value={form.upiId}
            onChange={(e) => setForm({ ...form, upiId: e.target.value })}
            placeholder="yourname@bank"
          />
        </label>
        <label className="settings-field">
          <span>Account / business name</span>
          <input
            className="settings-input"
            value={form.payeeName}
            onChange={(e) => setForm({ ...form, payeeName: e.target.value })}
            placeholder="Chalo Omkareshwar"
          />
        </label>
        <label className="settings-field settings-field-wide">
          <span>Instructions for customers (optional)</span>
          <input
            className="settings-input"
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            placeholder="Pay the exact amount, then enter the UTR number."
          />
        </label>
        <label className="settings-field settings-field-wide settings-toggle">
          <input
            type="checkbox"
            checked={form.qrEnabled}
            onChange={(e) => setForm({ ...form, qrEnabled: e.target.checked })}
          />
          <span>Show the QR payment option to customers</span>
        </label>
      </div>

      <div className="settings-actions">
        <button className="action-button" type="submit" disabled={saving || uploading || loading}>
          {saving ? "Saving..." : "Save payment settings"}
        </button>
        {form.qrImageUrl ? (
          <button
            className="mini-button danger"
            type="button"
            onClick={() => setForm({ ...form, qrImageUrl: "", qrEnabled: false })}
          >
            Remove QR code
          </button>
        ) : null}
      </div>
      {message ? <p className="status-line">{message}</p> : null}
      {error ? <p className="error-text">{error}</p> : null}
    </form>
  );
}

function SettingsPage() {
  const auth = useAdminAuth();
  const [profileForm, setProfileForm] = useState({ name: "", email: "", phone: "", avatar: "" });
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);

  if (!auth.user) {
    return <Navigate to="/login" replace />;
  }

  useEffect(() => {
    if (!auth.user) return;
    setProfileForm({
      name: auth.user.name || "",
      email: auth.user.email || "",
      phone: auth.user.phone || "",
      avatar: auth.user.avatar || ""
    });
  }, [auth.user]);

  const submitProfile = async (event) => {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");

    try {
      setProfileLoading(true);
      const { data } = await api.put("/admin/settings/profile", profileForm);
      setProfileMessage(data.message || "Profile updated successfully.");
      if (data.user && auth.setUser) {
        auth.setUser(data.user);
      }
    } catch (err) {
      setProfileError(getApiErrorMessage(err, "Unable to update profile."));
    } finally {
      setProfileLoading(false);
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New password and confirmation must match.");
      return;
    }

    try {
      setPasswordLoading(true);
      const { data } = await api.put("/admin/settings/password", {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword
      });
      setPasswordMessage(data.message || "Password updated successfully.");
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      setPasswordError(getApiErrorMessage(err, "Unable to update password."));
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <Shell>
      <section className="section-block settings-page">
        <div className="section-head settings-head">
          <div>
            <span className="eyebrow">Settings</span>
            <h3>Admin profile, security and payments</h3>
            <p>Update your details and password, and manage the QR code customers use to pay.</p>
          </div>
        </div>
        <div className="settings-layout">
          <form className="settings-card settings-profile-card" onSubmit={submitProfile}>
            <div className="settings-card-head">
              <div>
                <span className="eyebrow">Profile</span>
                <h3>Admin details</h3>
                <p>These details appear in the admin panel and help keep your account recognizable.</p>
              </div>
              <div className="settings-avatar-wrap">
                {profileForm.avatar ? (
                  <img src={resolveMediaSrc(profileForm.avatar)} alt={profileForm.name || "Admin"} />
                ) : (
                  <div className="settings-avatar-empty">{(profileForm.name || "CO").slice(0, 2).toUpperCase()}</div>
                )}
              </div>
            </div>

            <div className="settings-grid">
              <label className="settings-field">
                <span>Full Name</span>
                <input
                  className="settings-input"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  placeholder="Admin name"
                />
              </label>
              <label className="settings-field">
                <span>Email Address</span>
                <input
                  className="settings-input"
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  placeholder="admin@example.com"
                />
              </label>
              <label className="settings-field">
                <span>Contact Number</span>
                <input
                  className="settings-input"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                />
              </label>
              <label className="settings-field">
                <span>Avatar URL</span>
                <input
                  className="settings-input"
                  value={profileForm.avatar}
                  onChange={(e) => setProfileForm({ ...profileForm, avatar: e.target.value })}
                  placeholder="https://..."
                />
              </label>
              <label className="settings-field settings-field-wide">
                <span>Upload Avatar</span>
                <input
                  className="settings-file"
                  type="file"
                  accept="image/*"
                  disabled={avatarLoading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      setAvatarLoading(true);
                      const avatar = await uploadImageToServer(file, "admin-avatar");
                      setProfileForm((current) => ({ ...current, avatar }));
                      setProfileMessage("Avatar uploaded. Save profile to apply the change.");
                      setProfileError("");
                    } catch (err) {
                      setProfileError(err.response?.data?.message || "Unable to upload avatar.");
                    } finally {
                      setAvatarLoading(false);
                      e.target.value = "";
                    }
                  }}
                />
                <small>{avatarLoading ? "Uploading avatar..." : "Uploading will store the image on the server and use the returned URL."}</small>
              </label>
            </div>

            <div className="settings-actions">
              <button className="action-button" type="submit" disabled={profileLoading}>
                {profileLoading ? "Saving Profile..." : "Save Profile"}
              </button>
              <button
                className="mini-button"
                type="button"
                onClick={() =>
                  setProfileForm({
                    name: auth.user.name || "",
                    email: auth.user.email || "",
                    phone: auth.user.phone || "",
                    avatar: auth.user.avatar || ""
                  })
                }
              >
                Reset
              </button>
            </div>
            {profileMessage ? <p className="status-line">{profileMessage}</p> : null}
            {profileError ? <p className="error-text">{profileError}</p> : null}
          </form>

          <form className="settings-card settings-security-card" onSubmit={submitPassword}>
            <div className="settings-card-head">
              <div>
                <span className="eyebrow">Security</span>
                <h3>Password management</h3>
                <p>Change the admin password whenever you need a quick security refresh.</p>
              </div>
            </div>
            <div className="settings-grid settings-grid-tight">
              <label className="settings-field settings-field-wide">
                <span>Current Password</span>
                <input
                  className="settings-input"
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  placeholder="Current password"
                />
              </label>
              <label className="settings-field">
                <span>New Password</span>
                <input
                  className="settings-input"
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  placeholder="New password"
                />
              </label>
              <label className="settings-field">
                <span>Confirm Password</span>
                <input
                  className="settings-input"
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                  placeholder="Confirm new password"
                />
              </label>
            </div>
            <div className="settings-actions">
              <button className="action-button" type="submit" disabled={passwordLoading}>
                {passwordLoading ? "Updating..." : "Update Password"}
              </button>
            </div>
            {passwordMessage ? <p className="status-line">{passwordMessage}</p> : null}
            {passwordError ? <p className="error-text">{passwordError}</p> : null}
          </form>

          <PaymentSettingsCard />
        </div>
      </section>
    </Shell>
  );
}

function DashboardPage({ view = "dashboard" }) {
  const auth = useAdminAuth();
  const show = (key) => view === "all" || view === key || (view === "dashboard" && key === "dashboard");
  const [summary, setSummary] = useState({});
  const [users, setUsers] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [applications, setApplications] = useState([]);
  const [passwordEditor, setPasswordEditor] = useState(null); // { id, name, value }
  const [rejecting, setRejecting] = useState(null); // { kind: "driver" | "application", id, reason }
  const [ticketNotes, setTicketNotes] = useState({});
  const [reviews, setReviews] = useState([]);
  const [reviewReplies, setReviewReplies] = useState({});
  const [blogs, setBlogs] = useState([]);
  const [pricing, setPricing] = useState(null);
  const [listings, setListings] = useState([]);
  const [tableBookings, setTableBookings] = useState([]);
  const [messageLog, setMessageLog] = useState({ messages: [], summary: {} });
  const [testEmail, setTestEmail] = useState("");
  const [testEmailBusy, setTestEmailBusy] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState(null);
  const [channels, setChannels] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listingModalOpen, setListingModalOpen] = useState(false);
  const [listingModalMode, setListingModalMode] = useState("create");
  const [editingListingId, setEditingListingId] = useState(null);
  const [editingBlogId, setEditingBlogId] = useState(null);
  const [listingPreview, setListingPreview] = useState({ imageUrl: "", gallery: [] });
  const [blogForm, setBlogForm] = useState({
    title: "",
    slug: "",
    category: "Travel Guides",
    excerpt: "",
    content: "",
    coverImage: "",
    tags: "",
    seoTitle: "",
    seoDescription: "",
    published: true,
    featured: false
  });
  const [listingForm, setListingForm] = useState({
    type: "hotel",
    name: "",
    slug: "",
    category: "",
    city: "Omkareshwar",
    location: "",
    address: "",
    description: "",
    longDescription: "",
    price: 0,
    priceRange: "",
    numberOfRooms: 0,
    rating: 4.5,
    featured: true,
    availabilityStatus: "available",
    contact: "",
    contactNumber: "",
    whatsappNumber: "",
    mapsLocation: "",
    latitude: "",
    longitude: "",
    website: "",
    cuisineType: "",
    averageCost: "",
    openingTime: "",
    closingTime: "",
    history: "",
    importance: "",
    timings: "",
    aartiTimings: "",
    distanceFromTemple: "",
    facilities: "",
    amenities: "",
    roomTypes: "",
    nearbyAttractions: "",
    nearbyHotels: "",
    nearbyRestaurants: "",
    nearbyTemples: "",
    menuHighlights: "",
    imageUrl: "",
    gallery: [],
    metaTitle: "",
    metaDescription: ""
  });

  /**
   * Wraps every write so a rejected request surfaces in the UI instead of
   * disappearing into an unhandled promise rejection. Silent failures here were
   * why listings appeared to save from the admin site but never reached the
   * database or the user website.
   */
  const runAction = async (action, { success = "", failure = "Action failed." } = {}) => {
    try {
      setBusy(true);
      setFeedback(null);
      const result = await action();
      if (success) {
        setFeedback({ type: "success", message: success });
      }
      return result;
    } catch (error) {
      setFeedback({ type: "error", message: getApiErrorMessage(error, failure) });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const loadAll = async () => {
    const [summaryRes, usersRes, driversRes, bookingsRes, listingsRes] = await Promise.all([
      api.get("/admin/dashboard/summary"),
      api.get("/admin/dashboard/users"),
      api.get("/admin/dashboard/drivers"),
      api.get("/admin/dashboard/bookings"),
      api.get("/admin/listings")
    ]);

    setSummary(summaryRes.data.stats);
    setUsers(usersRes.data.users);
    setDrivers(driversRes.data.drivers);
    setBookings(bookingsRes.data.bookings);
    setListings(listingsRes.data.listings);
    const [paymentsRes, notificationsRes] = await Promise.all([
      api.get("/admin/dashboard/payments"),
      api.get("/admin/dashboard/notifications")
    ]);
    const [ticketsRes, pricingRes] = await Promise.all([
      api.get("/admin/dashboard/tickets"),
      api.get("/admin/pricing")
    ]);
    const [blogsRes, reviewsRes] = await Promise.all([api.get("/admin/blogs"), api.get("/admin/reviews")]);
    const applicationsRes = await api.get("/admin/applications");
    setApplications(applicationsRes.data.applications || []);
    const [tableBookingsRes, messagesRes, channelsRes] = await Promise.all([
      api.get("/admin/dashboard/table-bookings"),
      api.get("/admin/dashboard/messages"),
      api.get("/admin/dashboard/channels")
    ]);
    setTableBookings(tableBookingsRes.data.tableBookings || []);
    setMessageLog(messagesRes.data || { messages: [], summary: {} });
    setChannels(channelsRes.data.channels || null);
    setPayments(paymentsRes.data.payments);
    setNotifications(notificationsRes.data.notifications);
    setTickets(ticketsRes.data.tickets);
    setPricing(pricingRes.data.pricing);
    setBlogs(blogsRes.data.blogs);
    setReviews(reviewsRes.data.reviews);
    setReviewReplies(
      Object.fromEntries((reviewsRes.data.reviews || []).map((item) => [item._id, item.adminReply || ""]))
    );
  };

  const spotlightListings = listings.slice(0, 3);

  useEffect(() => {
    if (auth.user) {
      loadAll().catch((error) => {
        setFeedback({ type: "error", message: getApiErrorMessage(error, "Unable to load admin data.") });
      });
    }
  }, [auth.user]);

  if (!auth.user) {
    return <Navigate to="/login" replace />;
  }

  const splitList = (value) =>
    String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

  const normalizeListingMedia = (imageUrl = "", gallery = []) => {
    const rawGallery = Array.isArray(gallery) ? gallery : [];
    const normalizedImage = String(imageUrl || "").trim();
    const merged = [normalizedImage, ...rawGallery].filter(Boolean);
    return [
      normalizedImage || merged.find((item) => /\/uploads\//i.test(item)) || merged[0] || "",
      ...merged.filter((item) => item !== normalizedImage && !/^\/images\//i.test(item))
    ].filter(Boolean);
  };

  const readFileAsDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Unable to read file."));
      reader.readAsDataURL(file);
    });

  const uploadFileToServer = async (file, prefix) => {
    const dataUrl = await readFileAsDataUrl(file);
    const { data } = await api.post("/admin/uploads/image", {
      dataUrl,
      filename: `${prefix}-${file.name || "image"}`
    });
    return data.url;
  };

  const resetListingForm = () => {
    setListingForm({
      type: "hotel",
      name: "",
      slug: "",
      category: "",
      city: "Omkareshwar",
      location: "",
      address: "",
      description: "",
      longDescription: "",
      price: 0,
      priceRange: "",
      numberOfRooms: 0,
      rating: 4.5,
      featured: true,
      availabilityStatus: "available",
      contact: "",
      contactNumber: "",
      whatsappNumber: "",
      mapsLocation: "",
      latitude: "",
      longitude: "",
      website: "",
      cuisineType: "",
      averageCost: "",
      openingTime: "",
      closingTime: "",
      history: "",
      importance: "",
      timings: "",
      aartiTimings: "",
      distanceFromTemple: "",
      facilities: "",
      amenities: "",
      roomTypes: "",
      nearbyAttractions: "",
      nearbyHotels: "",
      nearbyRestaurants: "",
      nearbyTemples: "",
      menuHighlights: "",
      imageUrl: "",
      gallery: [],
      metaTitle: "",
      metaDescription: ""
    });
    setListingPreview({ imageUrl: "", gallery: [] });
    setEditingListingId(null);
  };

  const openListingModal = (mode = "create", item = null) => {
    if (mode === "create") {
      resetListingForm();
    }
    if (mode === "edit" && item) {
      editListing(item);
    }
    if (mode === "view" && item) {
      setListingModalMode("view");
      editListing(item);
    }
    setListingModalMode(mode);
    setListingModalOpen(true);
  };

  const closeListingModal = () => {
    setListingModalOpen(false);
    setListingModalMode("create");
  };

  const createListing = async (event) => {
    event.preventDefault();
    const payload = {
      ...listingForm,
      gallery: normalizeListingMedia(listingForm.imageUrl, listingForm.gallery),
      facilities: splitList(listingForm.facilities),
      amenities: splitList(listingForm.amenities),
      roomTypes: splitList(listingForm.roomTypes),
      nearbyAttractions: splitList(listingForm.nearbyAttractions),
      nearbyHotels: splitList(listingForm.nearbyHotels),
      nearbyRestaurants: splitList(listingForm.nearbyRestaurants),
      nearbyTemples: splitList(listingForm.nearbyTemples),
      menuHighlights: splitList(listingForm.menuHighlights),
      latitude: listingForm.latitude === "" ? null : Number(listingForm.latitude),
      longitude: listingForm.longitude === "" ? null : Number(listingForm.longitude)
    };
    if (
      (payload.latitude !== null && !(Math.abs(payload.latitude) <= 90)) ||
      (payload.longitude !== null && !(Math.abs(payload.longitude) <= 180))
    ) {
      setFeedback({ type: "error", message: "Latitude must be between -90 and 90 and longitude between -180 and 180." });
      return;
    }
    if (!String(payload.name || "").trim()) {
      setFeedback({ type: "error", message: "Listing name is required." });
      return;
    }

    const saved = await runAction(
      async () => {
        if (editingListingId) {
          await api.put(`/admin/listings/${editingListingId}`, payload);
        } else {
          await api.post("/admin/listings", payload);
        }
        return true;
      },
      {
        success: editingListingId
          ? `"${payload.name}" updated and live on the user website.`
          : `"${payload.name}" published to the user website.`,
        failure: "Could not save this listing."
      }
    );

    if (!saved) {
      return;
    }

    resetListingForm();
    closeListingModal();
    await loadAll();
  };

  const createBlog = async (event) => {
    event.preventDefault();
    const payload = {
      ...blogForm,
      tags: splitList(blogForm.tags)
    };
    if (!String(payload.title || "").trim()) {
      setFeedback({ type: "error", message: "Blog title is required." });
      return;
    }

    const saved = await runAction(
      async () => {
        if (editingBlogId) {
          await api.put(`/admin/blogs/${editingBlogId}`, payload);
        } else {
          await api.post("/admin/blogs", payload);
        }
        return true;
      },
      {
        success: editingBlogId ? "Blog post updated." : "Blog post published.",
        failure: "Could not save this blog post."
      }
    );

    if (!saved) {
      return;
    }

    setBlogForm({
      title: "",
      slug: "",
      category: "Travel Guides",
      excerpt: "",
      content: "",
      coverImage: "",
      tags: "",
      seoTitle: "",
      seoDescription: "",
      published: true,
      featured: false
    });
    setEditingBlogId(null);
    await loadAll();
  };

  const updateBlog = async (id, payload) => {
    await runAction(() => api.put(`/admin/blogs/${id}`, payload), {
      success: "Blog post updated.",
      failure: "Could not update this blog post."
    });
    await loadAll();
  };

  const deleteBlog = async (id) => {
    await runAction(() => api.delete(`/admin/blogs/${id}`), {
      success: "Blog post deleted.",
      failure: "Could not delete this blog post."
    });
    await loadAll();
  };

  const editListing = (item) => {
    setEditingListingId(item._id);
    setListingForm({
      type: item.type || "hotel",
      name: item.name || "",
      slug: item.slug || "",
      category: item.category || "",
      city: item.city || "Omkareshwar",
      location: item.location || "",
      address: item.address || "",
      description: item.description || "",
      longDescription: item.longDescription || "",
      price: item.price || 0,
      priceRange: item.priceRange || "",
      numberOfRooms: item.numberOfRooms || 0,
      rating: item.rating || 4.5,
      featured: !!item.featured,
      availabilityStatus: item.availabilityStatus || "available",
      contact: item.contact || "",
      contactNumber: item.contactNumber || "",
      whatsappNumber: item.whatsappNumber || "",
      mapsLocation: item.mapsLocation || "",
      latitude: item.latitude ?? "",
      longitude: item.longitude ?? "",
      website: item.website || "",
      cuisineType: item.cuisineType || "",
      averageCost: item.averageCost || "",
      openingTime: item.openingTime || "",
      closingTime: item.closingTime || "",
      history: item.history || "",
      importance: item.importance || "",
      timings: item.timings || "",
      aartiTimings: item.aartiTimings || "",
      distanceFromTemple: item.distanceFromTemple || "",
      facilities: (item.facilities || []).join(", "),
      amenities: (item.amenities || []).join(", "),
      roomTypes: (item.roomTypes || []).join(", "),
      nearbyAttractions: (item.nearbyAttractions || []).join(", "),
      nearbyHotels: (item.nearbyHotels || []).join(", "),
      nearbyRestaurants: (item.nearbyRestaurants || []).join(", "),
      nearbyTemples: (item.nearbyTemples || []).join(", "),
      menuHighlights: (item.menuHighlights || []).join(", "),
      imageUrl: item.imageUrl || "",
      gallery: item.gallery || [],
      metaTitle: item.metaTitle || "",
      metaDescription: item.metaDescription || ""
    });
    setListingPreview({ imageUrl: item.imageUrl || "", gallery: item.gallery || [] });
  };

  const editBlog = (item) => {
    setEditingBlogId(item._id);
    setBlogForm({
      title: item.title || "",
      slug: item.slug || "",
      category: item.category || "Travel Guides",
      excerpt: item.excerpt || "",
      content: item.content || "",
      coverImage: item.coverImage || "",
      tags: (item.tags || []).join(", "),
      seoTitle: item.seoTitle || "",
      seoDescription: item.seoDescription || "",
      published: item.published ?? true,
      featured: item.featured ?? false
    });
  };

  const updateReview = async (id, status) => {
    await runAction(
      () =>
        api.patch(`/admin/reviews/${id}`, {
          status,
          adminReply: reviewReplies[id] ?? ""
        }),
      { success: `Review ${status}.`, failure: "Could not update this review." }
    );
    await loadAll();
  };

  const saveReviewReply = async (id) => {
    await runAction(
      () =>
        api.patch(`/admin/reviews/${id}`, {
          adminReply: reviewReplies[id] ?? ""
        }),
      { success: "Reply saved.", failure: "Could not save this reply." }
    );
    await loadAll();
  };

  const deleteReview = async (id) => {
    await runAction(() => api.delete(`/admin/reviews/${id}`), {
      success: "Review deleted.",
      failure: "Could not delete this review."
    });
    await loadAll();
  };

  const updateTableBooking = async (id, status) => {
    await runAction(() => api.patch(`/admin/dashboard/table-bookings/${id}`, { status }), {
      success: `Table booking marked as ${status}.`,
      failure: "Could not update this table booking."
    });
    await loadAll();
  };

  const updateBooking = async (id, status) => {
    await runAction(() => api.patch(`/admin/dashboard/bookings/${id}`, { status }), {
      success: `Booking marked as ${String(status).replace(/_/g, " ")}.`,
      failure: "Could not update this booking."
    });
    await loadAll();
  };

  const sendTestEmailNow = async (event) => {
    event.preventDefault();
    setTestEmailResult(null);
    try {
      setTestEmailBusy(true);
      const { data } = await api.post("/admin/dashboard/channels/test-email", { to: testEmail });
      setTestEmailResult({ ok: true, text: data.message + (data.replyTo ? ` Replies go to ${data.replyTo}.` : "") });
      await loadAll();
    } catch (err) {
      setTestEmailResult({ ok: false, text: getApiErrorMessage(err, "Could not send the test email.") });
    } finally {
      setTestEmailBusy(false);
    }
  };

  const markBookingPaid = async (item) => {
    await runAction(() => api.patch(`/admin/dashboard/bookings/${item._id}/payment`, { action: "received", reference: item.paymentReference }), {
      success: `Payment for ${item.bookingId} marked as received.`,
      failure: "Could not mark this payment as received."
    });
    await loadAll();
  };

  const markTablePaid = async (item) => {
    await runAction(() => api.patch(`/admin/dashboard/table-bookings/${item._id}/payment`, { reference: item.paymentReference }), {
      success: `Payment for ${item.bookingId} marked as received.`,
      failure: "Could not mark this payment as received."
    });
    await loadAll();
  };

  /**
   * Issues a fresh driver password. When no delivery channel is configured the
   * API hands the password back so the admin can pass it on manually.
   */
  const sendDriverPassword = async (id, name) => {
    const result = await runAction(() => api.post(`/admin/dashboard/drivers/${id}/password`), {
      failure: "Could not issue a password for this driver."
    });

    if (!result) return;

    const { delivered = [], password, message } = result.data || {};
    setFeedback({
      type: delivered.length ? "success" : "error",
      message: password
        ? `${message} Password for ${name}: ${password}`
        : `${message} (${name})`
    });
  };

  /** The admin types a new password for the driver (for example one agreed over the phone). */
  const saveDriverPassword = async () => {
    const value = passwordEditor?.value || "";
    if (value.length < 8) {
      setFeedback({ type: "error", message: "The new password must be at least 8 characters." });
      return;
    }
    const result = await runAction(() => api.put(`/admin/dashboard/drivers/${passwordEditor.id}/password`, { password: value }), {
      failure: "Could not change this driver's password."
    });
    if (!result) return;
    setFeedback({ type: "success", message: result.data?.message || "Password changed." });
    setPasswordEditor(null);
  };

  /** Opens a driver's private document. It is fetched with the admin token, so the link cannot be shared. */
  const openDriverDocument = async (path) => {
    try {
      const id = String(path).split("/").pop();
      const { data } = await api.get(`/admin/private-media/${id}`, { responseType: "blob" });
      window.open(URL.createObjectURL(data), "_blank", "noopener");
    } catch (err) {
      setFeedback({ type: "error", message: getApiErrorMessage(err, "Could not open this document.") });
    }
  };

  const confirmReject = async () => {
    if (!rejecting) return;
    if (!rejecting.reason.trim()) {
      setFeedback({ type: "error", message: "Write a short reason first so they know what to fix." });
      return;
    }
    if (rejecting.kind === "driver") {
      await updateDriver(rejecting.id, "rejected", rejecting.reason);
    } else {
      await runAction(() => api.patch(`/admin/applications/${rejecting.id}/reject`, { reason: rejecting.reason }), {
        success: "Application rejected and the applicant was emailed.",
        failure: "Could not reject this application."
      });
      await loadAll();
    }
    setRejecting(null);
  };

  const approveApplication = async (item) => {
    await runAction(() => api.patch(`/admin/applications/${item._id}/approve`, {}), {
      success: `${item.businessName} is now listed on the website and the owner was emailed.`,
      failure: "Could not approve this application."
    });
    await loadAll();
  };

  const updateDriver = async (id, status, reason = "") => {
    await runAction(() => api.patch(`/admin/dashboard/drivers/${id}`, { status, reason }), {
      success: `Driver marked as ${String(status).replace(/_/g, " ")}.`,
      failure: "Could not update this driver."
    });
    await loadAll();
  };

  const toggleFeatured = async (item) => {
    const { _id, createdAt, updatedAt, __v, ...rest } = item;
    await runAction(() => api.put(`/admin/listings/${item._id}`, { ...rest, featured: !item.featured }), {
      success: item.featured ? `"${item.name}" removed from featured.` : `"${item.name}" marked as featured.`,
      failure: "Could not update this listing."
    });
    await loadAll();
  };

  const deleteListing = async (id) => {
    await runAction(() => api.delete(`/admin/listings/${id}`), {
      success: "Listing deleted.",
      failure: "Could not delete this listing."
    });
    await loadAll();
  };

  const updatePricing = async (payload) => {
    await runAction(() => api.put("/admin/pricing", payload), {
      success: "Pricing updated.",
      failure: "Could not update pricing."
    });
    await loadAll();
  };

  const updateTicket = async (id, status, adminNote) => {
    await runAction(
      () =>
        api.patch(`/admin/dashboard/tickets/${id}`, {
          status,
          adminNote: adminNote || ""
        }),
      { success: "Support ticket updated.", failure: "Could not update this ticket." }
    );
    setTicketNotes((current) => ({ ...current, [id]: "" }));
    await loadAll();
  };

  const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => {
    const count = reviews.filter((item) => Math.round(Number(item.rating || 0)) === rating).length;
    return { rating, count };
  });
  const averageRating = reviews.length
    ? (reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0) / reviews.length).toFixed(1)
    : "0.0";
  const approvedReviews = reviews.filter((item) => item.status === "approved").length;
  const pendingReviews = reviews.filter((item) => item.status === "pending").length;

  return (
    <Shell>
      {feedback ? (
        <div className={`admin-feedback admin-feedback-${feedback.type}`} role="status">
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss message">
            &times;
          </button>
        </div>
      ) : null}
      {busy ? <div className="admin-busy-bar" role="progressbar" aria-label="Saving" /> : null}
      {show("pricing") ? (
      <section className="section-block" id="pricing">
        <div className="section-head">
          <div>
            <span className="eyebrow">Price Management</span>
            <h3>Per kilometer fare control</h3>
          </div>
        </div>
        {pricing ? (
          <div className="pricing-grid">
            {["bike", "auto", "cab", "traveller"].map((type) => (
              <article className="pricing-card" key={type}>
                <h4>{type.toUpperCase()}</h4>
                <label>
                  Base Fare
                  <input
                    type="number"
                    value={pricing.baseFares?.[type] ?? 0}
                    onChange={(e) =>
                      setPricing((current) => ({
                        ...current,
                        baseFares: { ...current.baseFares, [type]: Number(e.target.value) }
                      }))
                    }
                  />
                </label>
                <label>
                  Per KM
                  <input
                    type="number"
                    value={pricing.perKmRates?.[type] ?? 0}
                    onChange={(e) =>
                      setPricing((current) => ({
                        ...current,
                        perKmRates: { ...current.perKmRates, [type]: Number(e.target.value) }
                      }))
                    }
                  />
                </label>
                <label>
                  Convenience Fee
                  <input
                    type="number"
                    value={pricing.convenienceFees?.[type] ?? 0}
                    onChange={(e) =>
                      setPricing((current) => ({
                        ...current,
                        convenienceFees: { ...current.convenienceFees, [type]: Number(e.target.value) }
                      }))
                    }
                  />
                </label>
                <label>
                  ETA Minutes
                  <input
                    type="number"
                    value={pricing.etaMinutes?.[type] ?? 0}
                    onChange={(e) =>
                      setPricing((current) => ({
                        ...current,
                        etaMinutes: { ...current.etaMinutes, [type]: Number(e.target.value) }
                      }))
                    }
                  />
                </label>
                <button
                  className="action-button"
                  type="button"
                  onClick={() =>
                    updatePricing({
                      ...pricing,
                      key: "default"
                    })
                  }
                >
                  Save {type}
                </button>
              </article>
            ))}
            <article className="pricing-card">
              <h4>Global Settings</h4>
              <label>
                Taxes %
                <input
                  type="number"
                  value={pricing.taxesPercent ?? 5}
                  onChange={(e) => setPricing((current) => ({ ...current, taxesPercent: Number(e.target.value) }))}
                />
              </label>
              <label>
                Platform commission % (taken from each ride)
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  value={pricing.commissionPercent ?? 3}
                  onChange={(e) => setPricing((current) => ({ ...current, commissionPercent: e.target.value === "" ? "" : Number(e.target.value) }))}
                />
              </label>
              <label>
                Currency
                <input
                  value={pricing.currency ?? "inr"}
                  onChange={(e) => setPricing((current) => ({ ...current, currency: e.target.value }))}
                />
              </label>
              <button className="action-button" type="button" onClick={() => updatePricing({ ...pricing, key: "default" })}>
                Save Global Settings
              </button>
            </article>
          </div>
        ) : null}
      </section>
      ) : null}

      {show("dashboard") ? (
      <section className="hero-panel dashboard-hero-panel">
        <div className="dashboard-hero-copy">
          <span className="eyebrow">Admin dashboard</span>
          <h2>Platform control center</h2>
          <p>Monitor user growth, manage bookings and control all public listings from one screen.</p>
          <div className="dashboard-quick-actions">
            <Link className="ghost-button" to="/listings">
              Manage Listings
            </Link>
            <Link className="ghost-button" to="/bookings">
              Review Bookings
            </Link>
            <Link className="ghost-button" to="/tickets">
              Support Tickets
            </Link>
          </div>
        </div>
        <div className="dashboard-hero-side glass-card">
          <div className="dashboard-hero-side-top">
            <div>
              <span className="scene-label">Today’s snapshot</span>
              <strong>{summary.totalRevenue ?? 0} total revenue</strong>
            </div>
            <span className="badge">Live</span>
          </div>
          <div className="dashboard-hero-mini-grid">
            <article>
              <span>Users</span>
              <strong>{summary.users ?? 0}</strong>
            </article>
            <article>
              <span>Bookings</span>
              <strong>{summary.bookings ?? 0}</strong>
            </article>
            <article>
              <span>Listings</span>
              <strong>{summary.listings ?? 0}</strong>
            </article>
            <article>
              <span>Pending approvals</span>
              <strong>{summary.pendingApprovals ?? 0}</strong>
            </article>
          </div>
        </div>
        <div className="dashboard-kpi-grid">
          <StatCard label="Active Drivers" value={summary.activeDrivers ?? 0} />
          <StatCard label="Hotels" value={summary.hotels ?? 0} />
          <StatCard label="Restaurants" value={summary.restaurants ?? 0} />
          <StatCard label="Temples" value={summary.temples ?? 0} />
          <StatCard label="Reviews" value={summary.reviews ?? 0} />
          <StatCard label="Monthly Revenue" value={`Rs ${summary.monthlyRevenue ?? 0}`} />
        </div>
        <div className="dashboard-spotlight">
          {spotlightListings.map((item) => (
            <article className="dashboard-spotlight-card" key={item._id}>
              <MediaThumb
                src={item.imageUrl || item.gallery?.[0]}
                alt={item.name}
                emptyLabel={item.name ? "No image" : "No image"}
              />
              <div>
                <span className="badge">{item.type}</span>
                <strong>{item.name}</strong>
                <p>{item.location || item.city || "Omkareshwar"}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("listings") ? (
      <section className="section-block" id="listings">
        <div className="section-head">
          <div>
            <span className="eyebrow">Listings manager</span>
            <h3>All created listings</h3>
          </div>
          <div className="section-head-actions">
            <span className="listing-count">{listings.length} listings</span>
            <button className="action-button" type="button" onClick={() => openListingModal("create")}>
              Add Listing
            </button>
          </div>
        </div>
        <div className="listing-table-wrap">
          <table className="listing-table">
            <thead>
              <tr>
                <th>Image</th>
                <th>Name</th>
                <th>Type</th>
                <th>Location</th>
                <th>Status</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {listings.map((item) => (
                <tr key={item._id}>
                  <td>
                    <MediaThumb
                      src={pickBestMediaSrc([item.imageUrl, ...(item.gallery || [])])}
                      alt={item.name}
                      emptyLabel="No image"
                    />
                  </td>
                  <td>
                    <strong>{item.name}</strong>
                    <p>{item.category || item.description || "-"}</p>
                  </td>
                  <td>
                    <span className="badge">{item.type}</span>
                  </td>
                  <td>
                    <div className="listing-cell-stack">
                      <strong>{item.location || "-"}</strong>
                      <span>{item.city || "Omkareshwar"}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`status-pill ${item.availabilityStatus === "available" || item.availabilityStatus === "open" ? "status-pill-success" : ""}`}>
                      {item.featured ? "Featured" : "Normal"}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions listing-actions">
                      <button className="mini-button" type="button" onClick={() => openListingModal("view", item)}>
                        View
                      </button>
                      <button className="mini-button" type="button" onClick={() => openListingModal("edit", item)}>
                        Edit
                      </button>
                      <button className="mini-button danger" onClick={() => deleteListing(item._id)} type="button">
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!listings.length ? (
                <tr>
                  <td colSpan="6">
                    <div className="empty-box">No listings yet. Add your first listing.</div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      ) : null}

      {listingModalOpen ? (
        <div className="modal-backdrop" onClick={closeListingModal} role="presentation">
          <div className="listing-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <span className="eyebrow">{listingModalMode === "view" ? "View Listing" : editingListingId ? "Edit Listing" : "Add Listing"}</span>
                <h3>{listingForm.name || "Listing details"}</h3>
              </div>
              <button className="mini-button" type="button" onClick={closeListingModal}>
                Close
              </button>
            </div>

            <form className="listing-modal-form" onSubmit={createListing}>
              <fieldset className="listing-fieldset" disabled={listingModalMode === "view"}>
                <ListingSection title="Basic Details" description="Core information for the listing card and detail page.">
                  <ListingField label="Listing Type">
                    <select value={listingForm.type} onChange={(e) => setListingForm({ ...listingForm, type: e.target.value })}>
                      <option value="hotel">Hotel</option>
                      <option value="dharamshala">Dharamshala</option>
                      <option value="temple">Temple</option>
                      <option value="restaurant">Restaurant</option>
                      <option value="route">Route</option>
                      <option value="service">Service</option>
                    </select>
                  </ListingField>
                  <ListingField label="Name">
                    <input placeholder="Enter listing name" value={listingForm.name} onChange={(e) => setListingForm({ ...listingForm, name: e.target.value })} />
                  </ListingField>
                  <ListingField label="Slug">
                    <input placeholder="e.g. indore-to-omkareshwar" value={listingForm.slug} onChange={(e) => setListingForm({ ...listingForm, slug: e.target.value })} />
                  </ListingField>
                  <ListingField label="Category">
                    <input placeholder="e.g. budget, pilgrim, family" value={listingForm.category} onChange={(e) => setListingForm({ ...listingForm, category: e.target.value })} />
                  </ListingField>
                  <ListingField label="City">
                    <input placeholder="e.g. Omkareshwar" value={listingForm.city} onChange={(e) => setListingForm({ ...listingForm, city: e.target.value })} />
                  </ListingField>
                  <ListingField label="Location">
                    <input placeholder="e.g. Main Market" value={listingForm.location} onChange={(e) => setListingForm({ ...listingForm, location: e.target.value })} />
                  </ListingField>
                  <ListingField label="Address" wide>
                    <input placeholder="Full address" value={listingForm.address} onChange={(e) => setListingForm({ ...listingForm, address: e.target.value })} />
                  </ListingField>
                  <ListingField label="Short Description" wide>
                    <input placeholder="One line summary shown on cards" value={listingForm.description} onChange={(e) => setListingForm({ ...listingForm, description: e.target.value })} />
                  </ListingField>
                  <ListingField label="Long Description" wide>
                    <textarea
                      placeholder="Detailed description for detail page"
                      value={listingForm.longDescription}
                      onChange={(e) => setListingForm({ ...listingForm, longDescription: e.target.value })}
                    />
                  </ListingField>
                </ListingSection>

                <ListingSection title="Pricing & Availability" description="Useful for hotels, restaurants, routes and services.">
                  <ListingField label="Price">
                    <input type="number" placeholder="0" value={listingForm.price} onChange={(e) => setListingForm({ ...listingForm, price: Number(e.target.value) })} />
                  </ListingField>
                  <ListingField label="Price Range">
                    <input placeholder="e.g. Rs 500 - Rs 900" value={listingForm.priceRange} onChange={(e) => setListingForm({ ...listingForm, priceRange: e.target.value })} />
                  </ListingField>
                  <ListingField label="Number of Rooms">
                    <input type="number" placeholder="0" value={listingForm.numberOfRooms} onChange={(e) => setListingForm({ ...listingForm, numberOfRooms: Number(e.target.value) })} />
                  </ListingField>
                  <ListingField label="Rating">
                    <input type="number" step="0.1" placeholder="4.5" value={listingForm.rating} onChange={(e) => setListingForm({ ...listingForm, rating: Number(e.target.value) })} />
                  </ListingField>
                  <ListingField label="Availability Status">
                    <input placeholder="available / open / closed" value={listingForm.availabilityStatus} onChange={(e) => setListingForm({ ...listingForm, availabilityStatus: e.target.value })} />
                  </ListingField>
                </ListingSection>

                <ListingSection title="Contact & Online" description="Add public contact numbers and map links.">
                  <ListingField label="Contact Name">
                    <input placeholder="Contact person or business name" value={listingForm.contact} onChange={(e) => setListingForm({ ...listingForm, contact: e.target.value })} />
                  </ListingField>
                  <ListingField label="Contact Number">
                    <input placeholder="+91 mobile number" value={listingForm.contactNumber} onChange={(e) => setListingForm({ ...listingForm, contactNumber: e.target.value })} />
                  </ListingField>
                  <ListingField label="WhatsApp Number">
                    <input placeholder="+91 mobile number" value={listingForm.whatsappNumber} onChange={(e) => setListingForm({ ...listingForm, whatsappNumber: e.target.value })} />
                  </ListingField>
                  <ListingField label="Maps Location" wide>
                    <input placeholder="Google Maps search text or URL" value={listingForm.mapsLocation} onChange={(e) => setListingForm({ ...listingForm, mapsLocation: e.target.value })} />
                  </ListingField>
                  <ListingField label="Latitude (for driver matching)">
                    <input inputMode="decimal" placeholder="e.g. 22.2456" value={listingForm.latitude} onChange={(e) => setListingForm({ ...listingForm, latitude: e.target.value })} />
                  </ListingField>
                  <ListingField label="Longitude (for driver matching)">
                    <input inputMode="decimal" placeholder="e.g. 76.1507" value={listingForm.longitude} onChange={(e) => setListingForm({ ...listingForm, longitude: e.target.value })} />
                  </ListingField>
                  <ListingField label="Website" wide>
                    <input placeholder="https://example.com" value={listingForm.website} onChange={(e) => setListingForm({ ...listingForm, website: e.target.value })} />
                  </ListingField>
                </ListingSection>

                <ListingSection title="Details" description="Extra data for detail pages and SEO snippets.">
                  <ListingField label="Cuisine Type">
                    <input placeholder="Vegetarian, family, fast food" value={listingForm.cuisineType} onChange={(e) => setListingForm({ ...listingForm, cuisineType: e.target.value })} />
                  </ListingField>
                  <ListingField label="Average Cost">
                    <input placeholder="e.g. Rs 120 - Rs 300" value={listingForm.averageCost} onChange={(e) => setListingForm({ ...listingForm, averageCost: e.target.value })} />
                  </ListingField>
                  <ListingField label="Opening Time">
                    <input placeholder="e.g. 7:00 AM" value={listingForm.openingTime} onChange={(e) => setListingForm({ ...listingForm, openingTime: e.target.value })} />
                  </ListingField>
                  <ListingField label="Closing Time">
                    <input placeholder="e.g. 10:00 PM" value={listingForm.closingTime} onChange={(e) => setListingForm({ ...listingForm, closingTime: e.target.value })} />
                  </ListingField>
                  <ListingField label="History" wide>
                    <input placeholder="Short history or background" value={listingForm.history} onChange={(e) => setListingForm({ ...listingForm, history: e.target.value })} />
                  </ListingField>
                  <ListingField label="Importance" wide>
                    <input placeholder="Why is this place important?" value={listingForm.importance} onChange={(e) => setListingForm({ ...listingForm, importance: e.target.value })} />
                  </ListingField>
                  <ListingField label="Timings">
                    <input placeholder="Darshan or service timings" value={listingForm.timings} onChange={(e) => setListingForm({ ...listingForm, timings: e.target.value })} />
                  </ListingField>
                  <ListingField label="Aarti Timings">
                    <input placeholder="Morning / evening aarti" value={listingForm.aartiTimings} onChange={(e) => setListingForm({ ...listingForm, aartiTimings: e.target.value })} />
                  </ListingField>
                  <ListingField label="Distance From Temple">
                    <input placeholder="e.g. 1.2 KM" value={listingForm.distanceFromTemple} onChange={(e) => setListingForm({ ...listingForm, distanceFromTemple: e.target.value })} />
                  </ListingField>
                </ListingSection>

                <ListingSection title="Amenities" description="Enter comma separated values.">
                  <ListingField label="Facilities" wide>
                    <input placeholder="AC, parking, WiFi" value={listingForm.facilities} onChange={(e) => setListingForm({ ...listingForm, facilities: e.target.value })} />
                  </ListingField>
                  <ListingField label="Amenities" wide>
                    <input placeholder="Lift, food, hot water" value={listingForm.amenities} onChange={(e) => setListingForm({ ...listingForm, amenities: e.target.value })} />
                  </ListingField>
                  <ListingField label="Room Types" wide>
                    <input placeholder="Standard, deluxe, family suite" value={listingForm.roomTypes} onChange={(e) => setListingForm({ ...listingForm, roomTypes: e.target.value })} />
                  </ListingField>
                  <ListingField label="Nearby Attractions" wide>
                    <input placeholder="Temple, ghat, bridge" value={listingForm.nearbyAttractions} onChange={(e) => setListingForm({ ...listingForm, nearbyAttractions: e.target.value })} />
                  </ListingField>
                  <ListingField label="Nearby Hotels" wide>
                    <input placeholder="Hotel names separated by comma" value={listingForm.nearbyHotels} onChange={(e) => setListingForm({ ...listingForm, nearbyHotels: e.target.value })} />
                  </ListingField>
                  <ListingField label="Nearby Restaurants" wide>
                    <input placeholder="Restaurants separated by comma" value={listingForm.nearbyRestaurants} onChange={(e) => setListingForm({ ...listingForm, nearbyRestaurants: e.target.value })} />
                  </ListingField>
                  <ListingField label="Nearby Temples" wide>
                    <input placeholder="Temples separated by comma" value={listingForm.nearbyTemples} onChange={(e) => setListingForm({ ...listingForm, nearbyTemples: e.target.value })} />
                  </ListingField>
                  <ListingField label="Menu Highlights" wide>
                    <input placeholder="Thali, poha, snacks" value={listingForm.menuHighlights} onChange={(e) => setListingForm({ ...listingForm, menuHighlights: e.target.value })} />
                  </ListingField>
                </ListingSection>

                <ListingSection title="Media" description="Upload only the real image you want to show.">
                  <ListingField label="Image URL" wide>
                    <input placeholder="Optional direct image link" value={listingForm.imageUrl} onChange={(e) => setListingForm({ ...listingForm, imageUrl: e.target.value })} />
                  </ListingField>
                  <ListingField label="Upload Main Image" wide>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const imageUrl = await uploadFileToServer(file, "listing");
                        setListingForm((current) => ({ ...current, imageUrl, gallery: [imageUrl] }));
                        setListingPreview({ imageUrl, gallery: [imageUrl] });
                        e.target.value = "";
                      }}
                    />
                  </ListingField>
                  <ListingField label="Upload Gallery Images" wide>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        if (!files.length) return;
                        const gallery = await Promise.all(files.map((file) => uploadFileToServer(file, "gallery")));
                        const primaryImage = gallery[0] || "";
                        setListingForm((current) => ({ ...current, imageUrl: current.imageUrl || primaryImage, gallery }));
                        setListingPreview({ imageUrl: primaryImage || listingForm.imageUrl, gallery });
                        e.target.value = "";
                      }}
                    />
                  </ListingField>
                  <ListingField label="Preview" wide>
                    {resolveMediaSrc(listingPreview.imageUrl || listingPreview.gallery?.[0]) ? (
                      <img
                        className="listing-preview"
                        src={resolveMediaSrc(listingPreview.imageUrl || listingPreview.gallery?.[0])}
                        alt="Listing preview"
                      />
                    ) : (
                      <div className="listing-preview-empty">No image found</div>
                    )}
                  </ListingField>
                </ListingSection>

                <ListingSection title="SEO" description="Optional meta information for search and sharing.">
                  <ListingField label="Meta Title" wide>
                    <input placeholder="SEO title" value={listingForm.metaTitle} onChange={(e) => setListingForm({ ...listingForm, metaTitle: e.target.value })} />
                  </ListingField>
                  <ListingField label="Meta Description" wide>
                    <input placeholder="SEO description" value={listingForm.metaDescription} onChange={(e) => setListingForm({ ...listingForm, metaDescription: e.target.value })} />
                  </ListingField>
                </ListingSection>
              </fieldset>
              {listingModalMode !== "view" ? (
                <button className="action-button" type="submit">
                  {editingListingId ? "Update Listing" : "Add Listing"}
                </button>
              ) : null}
            </form>
          </div>
        </div>
      ) : null}

      {show("bookings") ? (
      <section className="section-block" id="bookings">
        <div className="section-head">
          <div>
            <span className="eyebrow">Bookings</span>
            <h3>Live booking approvals</h3>
          </div>
        </div>
        <div className="table-list">
          {bookings.map((item) => (
            <article className="booking-admin" key={item._id}>
              <div className="booking-top">
                <div className="booking-id">
                  <strong>{item.bookingId}</strong>
                  <span>
                    {item.vehicleType} &middot; Rs {item.totalAmount}
                  </span>
                </div>
                <span className={`status-pill st-${item.status}`}>{String(item.status).replace(/_/g, " ")}</span>
                <span className={`status-pill pay-${item.paymentStatus}`}>
                  {item.paymentChoice === "qr" ? "QR" : item.paymentChoice} &middot; {item.paymentStatus}
                </span>
              </div>

              <div className="route-line-admin">
                <div>
                  <small>Pickup</small>
                  <strong>{item.pickup}</strong>
                </div>
                <i aria-hidden="true">&rarr;</i>
                <div>
                  <small>Drop</small>
                  <strong>{item.destination}</strong>
                </div>
              </div>

              <dl className="driver-facts">
                <div>
                  <dt>Rider</dt>
                  <dd>{item.user?.name || "Unknown user"}</dd>
                </div>
                <div>
                  <dt>Rider email</dt>
                  <dd>{item.user?.email || "No email"}</dd>
                </div>
                <div>
                  <dt>Driver</dt>
                  <dd>{item.driverName || "Not assigned"}</dd>
                </div>
                <div>
                  <dt>ETA</dt>
                  <dd>{item.estimatedTimeMinutes} min</dd>
                </div>
              </dl>

              {item.paymentReference ? (
                <p className="driver-note info">
                  UTR / reference: <strong>{item.paymentReference}</strong>
                  {item.paymentStatus !== "paid" ? " - verify in your UPI app, then press Payment received" : ""}
                </p>
              ) : null}

              <div className="driver-actions">
                <div className="action-group">
                  <small>Ride steps</small>
                  <button className="mini-button" onClick={() => updateBooking(item._id, "accepted")} type="button">
                    Accept
                  </button>
                  <button className="mini-button" onClick={() => updateBooking(item._id, "driver_assigned")} type="button">
                    Assign
                  </button>
                  <button className="mini-button" onClick={() => updateBooking(item._id, "driver_reached")} type="button">
                    Reached
                  </button>
                  <button className="mini-button" onClick={() => updateBooking(item._id, "ride_started")} type="button">
                    Start
                  </button>
                  <button className="mini-button" onClick={() => updateBooking(item._id, "ride_completed")} type="button">
                    Complete
                  </button>
                </div>
                <div className="action-group">
                  <small>Payment</small>
                  {item.paymentStatus !== "paid" && item.status !== "cancelled" ? (
                    <button className="mini-button good" onClick={() => markBookingPaid(item)} type="button">
                      Payment received
                    </button>
                  ) : null}
                  <button className="mini-button good" onClick={() => updateBooking(item._id, "payment_settled")} type="button">
                    Settle
                  </button>
                  <button className="mini-button danger" onClick={() => updateBooking(item._id, "cancelled")} type="button">
                    Cancel booking
                  </button>
                </div>
              </div>
            </article>
          ))}
          {!bookings.length ? <div className="empty-box">No bookings yet.</div> : null}
        </div>
      </section>
      ) : null}

      {show("tables") ? (
      <section className="section-block" id="tables">
        <div className="section-head">
          <div>
            <span className="eyebrow">Restaurant Tables</span>
            <h3>Table reservations</h3>
            <p>Confirm or decline table bookings made from the restaurant pages.</p>
          </div>
          <div className="section-head-actions">
            <span className="listing-count">{tableBookings.length} bookings</span>
          </div>
        </div>
        <div className="table-list">
          {tableBookings.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>
                  {item.bookingId} | {item.restaurantName}
                </strong>
                <p>
                  {item.guests} guest(s) on {item.bookingDate} at {item.bookingTime}
                  {item.totalAmount ? ` | Est. Rs ${item.totalAmount}` : ""} |{" "}
                  {item.paymentChoice === "qr" ? "QR / UPI" : item.paymentChoice === "online" ? "Online" : "Pay at restaurant"} ({item.paymentStatus})
                </p>
                {item.paymentReference ? (
                  <p>
                    UTR / reference: <strong>{item.paymentReference}</strong>
                  </p>
                ) : null}
                <span>
                  {item.guestName} - {item.guestPhone}
                  {item.notes ? ` - ${item.notes}` : ""}
                </span>
              </div>
              <div className="table-actions">
                <span className="status-pill">{item.status}</span>
                {item.paymentStatus !== "paid" && item.status !== "cancelled" && item.totalAmount ? (
                  <button className="mini-button" onClick={() => markTablePaid(item)} type="button">
                    Payment received
                  </button>
                ) : null}
                <button className="mini-button" onClick={() => updateTableBooking(item._id, "confirmed")} type="button">
                  Confirm
                </button>
                <button className="mini-button" onClick={() => updateTableBooking(item._id, "seated")} type="button">
                  Seated
                </button>
                <button className="mini-button" onClick={() => updateTableBooking(item._id, "completed")} type="button">
                  Complete
                </button>
                <button className="mini-button danger" onClick={() => updateTableBooking(item._id, "cancelled")} type="button">
                  Cancel
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("messages") ? (
      <section className="section-block" id="messages">
        <div className="section-head">
          <div>
            <span className="eyebrow">Notifications</span>
            <h3>Message outbox</h3>
            <p>
              Every notification the platform tried to send on WhatsApp, SMS and email. Entries marked{" "}
              <strong>simulated</strong> were not delivered because that channel has no provider credentials yet.
            </p>
          </div>
          <div className="section-head-actions">
            {["sent", "simulated", "failed", "skipped"].map((key) =>
              messageLog.summary?.[key] ? (
                <span className="listing-count" key={key}>
                  {messageLog.summary[key]} {key}
                </span>
              ) : null
            )}
          </div>
        </div>

        <div className="channel-grid">
          {["whatsapp", "sms", "email"].map((key) => {
            const info = channels?.[key];
            const state = !info?.enabled ? "off" : info.configured ? "live" : "simulated";
            return (
              <article className={`channel-card channel-${state}`} key={key}>
                <span>{key}</span>
                <strong>
                  {state === "live" ? "Delivering" : state === "simulated" ? "Simulated" : "Turned off"}
                </strong>
                <p>
                  {state === "live"
                    ? `Messages are being delivered${info.provider ? ` via ${info.provider}` : ""}.`
                    : state === "simulated"
                      ? "Add provider credentials to start delivering."
                      : "Not included in NOTIFY_CHANNELS."}
                </p>
              </article>
            );
          })}
        </div>

        <form className="test-email-box" onSubmit={sendTestEmailNow}>
          <label className="settings-field">
            <span>Send a test email</span>
            <input
              className="settings-input"
              type="email"
              required
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="you@gmail.com"
            />
          </label>
          <button className="action-button" type="submit" disabled={testEmailBusy}>
            {testEmailBusy ? "Sending..." : "Send test email"}
          </button>
          {testEmailResult ? (
            <p className={testEmailResult.ok ? "status-line" : "error-text"}>{testEmailResult.text}</p>
          ) : null}
        </form>

        <div className="table-list">
          {(messageLog.messages || []).map((item) => (
            <article className="list-row message-row" key={item._id}>
              <div>
                <strong>
                  <span className={`channel-tag channel-tag-${item.channel}`}>{item.channel}</span>
                  {item.event.replace(/_/g, " ")} &rarr; {item.audience}
                </strong>
                {item.subject ? <p className="message-subject">{item.subject}</p> : null}
                <p className="message-body">{item.body}</p>
                <span>
                  {item.to || "no recipient"}
                  {item.bookingId ? ` | ${item.bookingId}` : ""}
                  {item.provider ? ` | ${item.provider}` : ""}
                  {item.reason ? ` | ${item.reason}` : ""}
                </span>
              </div>
              <span className={`status-pill message-status-${item.status}`}>{item.status}</span>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("users") ? (
      <section className="section-block" id="users">
        <div className="section-head">
          <div>
            <span className="eyebrow">Users</span>
            <h3>Registered travelers</h3>
          </div>
        </div>
        <div className="table-list">
          {users.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>{item.name}</strong>
                <p>{item.email}</p>
              </div>
              <span className="badge">{item.role}</span>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("drivers") ? (
      <section className="section-block" id="drivers">
        <div className="section-head">
          <div>
            <span className="eyebrow">Drivers</span>
            <h3>Driver accounts</h3>
          </div>
        </div>
        <div className="table-list">
          {drivers.length ? (
            drivers.map((item) => {
              const online = item.isOnline && item.location?.updatedAt && Date.now() - new Date(item.location.updatedAt).getTime() < 10 * 60 * 1000;
              const seen = item.location?.updatedAt ? Math.max(0, Math.round((Date.now() - new Date(item.location.updatedAt).getTime()) / 60000)) : null;
              const docs = Object.entries(item.documents || {}).filter(([, value]) => String(value).startsWith("/api/private-media/"));
              return (
                <article className="driver-card" key={item._id}>
                  <div className="driver-head">
                    <span className="driver-avatar">{String(item.name || "?").trim().slice(0, 1).toUpperCase()}</span>
                    <div className="driver-title">
                      <strong>{item.name}</strong>
                      <span>
                        {item.vehicleType} &middot; {item.vehicleNumber}
                      </span>
                    </div>
                    <span className={`status-pill st-${item.status}`}>{String(item.status || "").replace(/_/g, " ")}</span>
                    <span className={`presence ${online ? "on" : ""}`}>{online ? "Online now" : "Offline"}</span>
                  </div>

                  <dl className="driver-facts">
                    <div>
                      <dt>Mobile</dt>
                      <dd>{item.mobile}</dd>
                    </div>
                    <div>
                      <dt>Email</dt>
                      <dd>{item.email}</dd>
                    </div>
                    <div>
                      <dt>Rides</dt>
                      <dd>{item.totalRides ?? 0}</dd>
                    </div>
                    <div>
                      <dt>Rating</dt>
                      <dd>{item.rating ? Number(item.rating).toFixed(1) : "-"}</dd>
                    </div>
                    <div>
                      <dt>Login password</dt>
                      <dd>{item.passwordUpdatedAt ? "Set" : "Not set"}</dd>
                    </div>
                    <div>
                      <dt>Last position</dt>
                      <dd>{seen === null ? "-" : `${seen} min ago`}</dd>
                    </div>
                  </dl>

                  <div className="driver-actions">
                    <div className="action-group">
                      <small>Status</small>
                      <button className="mini-button" type="button" onClick={() => updateDriver(item._id, "under_review")}>
                        Review
                      </button>
                      <button className="mini-button good" type="button" onClick={() => updateDriver(item._id, "approved")}>
                        Approve
                      </button>
                      <button className="mini-button good" type="button" onClick={() => updateDriver(item._id, "active")}>
                        Activate
                      </button>
                      <button className="mini-button danger" type="button" onClick={() => setRejecting({ kind: "driver", id: item._id, reason: "" })}>
                        Reject
                      </button>
                    </div>
                    <div className="action-group">
                      <small>Login</small>
                      <button className="mini-button" type="button" onClick={() => sendDriverPassword(item._id, item.name)}>
                        Send password
                      </button>
                      <button className="mini-button" type="button" onClick={() => setPasswordEditor({ id: item._id, name: item.name, value: "" })}>
                        Set new password
                      </button>
                    </div>
                    <div className="action-group">
                      <small>Documents</small>
                      {docs.length ? (
                        docs.map(([key, value]) => (
                          <button key={key} className="mini-button doc" type="button" onClick={() => openDriverDocument(value)}>
                            {{ driverPhoto: "Photo", licenseCopy: "Licence", rcBook: "RC book", aadharCard: "Aadhar", vehiclePhoto: "Vehicle", insuranceCopy: "Insurance" }[key] || key}
                          </button>
                        ))
                      ) : (
                        <em>No documents uploaded</em>
                      )}
                    </div>
                  </div>

                  {item.status === "rejected" && item.rejectionReason ? <p className="driver-note">Rejected: {item.rejectionReason}</p> : null}
                  {passwordEditor?.id === item._id ? (
                    <div className="reject-row">
                      <input
                        autoFocus
                        type="text"
                        autoComplete="off"
                        placeholder={`New password for ${item.name} (at least 8 characters)`}
                        value={passwordEditor.value}
                        onChange={(e) => setPasswordEditor({ ...passwordEditor, value: e.target.value })}
                      />
                      <button className="mini-button good" type="button" onClick={saveDriverPassword}>
                        Save password
                      </button>
                      <button className="mini-button" type="button" onClick={() => setPasswordEditor(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : null}
                  {rejecting?.kind === "driver" && rejecting.id === item._id ? (
                    <div className="reject-row">
                      <input
                        autoFocus
                        placeholder="Reason shown to the driver (e.g. licence photo is blurry)"
                        value={rejecting.reason}
                        onChange={(e) => setRejecting({ ...rejecting, reason: e.target.value })}
                      />
                      <button className="mini-button danger" type="button" onClick={confirmReject}>
                        Confirm reject
                      </button>
                      <button className="mini-button" type="button" onClick={() => setRejecting(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })
          ) : (
            <div className="empty-box">No driver accounts yet.</div>
          )}
        </div>
      </section>
      ) : null}

      {show("applications") ? (
      <section className="section-block" id="applications">
        <div className="section-head">
          <div>
            <span className="eyebrow">Onboarding</span>
            <h3>Business applications</h3>
            <p>Hotels, dharamshalas and restaurants asking to be listed. Approving creates the listing and emails the owner.</p>
          </div>
          <div className="section-head-actions">
            <span className="listing-count">{applications.filter((a) => a.status === "pending").length} pending</span>
          </div>
        </div>
        <div className="table-list">
          {applications.length ? (
            applications.map((item) => (
              <article className="list-row" key={item._id}>
                <div>
                  <strong>
                    {item.businessName} ({item.businessType})
                  </strong>
                  <p>
                    {item.ownerName} | {item.phone} | {item.email}
                  </p>
                  <p>
                    {item.address}
                    {item.area ? ` - ${item.area}` : ""}
                    {item.startingPrice ? ` | from Rs ${item.startingPrice}` : ""}
                  </p>
                  {item.description ? <span>{item.description}</span> : null}
                  {item.mapsLink ? (
                    <p>
                      <a href={item.mapsLink} target="_blank" rel="noreferrer">
                        Open map link
                      </a>
                    </p>
                  ) : null}
                  {item.status === "rejected" && item.reviewNote ? <p>Rejected: {item.reviewNote}</p> : null}
                </div>
                <div className="table-actions">
                  <span className="status-pill">{item.status}</span>
                  {item.status === "pending" ? (
                    <>
                      <button className="mini-button" type="button" onClick={() => approveApplication(item)}>
                        Approve and list
                      </button>
                      <button className="mini-button danger" type="button" onClick={() => setRejecting({ kind: "application", id: item._id, reason: "" })}>
                        Reject
                      </button>
                    </>
                  ) : null}
                </div>
                {rejecting?.kind === "application" && rejecting.id === item._id ? (
                  <div className="reject-row">
                    <input
                      autoFocus
                      placeholder="Reason shown to the applicant"
                      value={rejecting.reason}
                      onChange={(e) => setRejecting({ ...rejecting, reason: e.target.value })}
                    />
                    <button className="mini-button danger" type="button" onClick={confirmReject}>
                      Confirm reject
                    </button>
                    <button className="mini-button" type="button" onClick={() => setRejecting(null)}>
                      Cancel
                    </button>
                  </div>
                ) : null}
              </article>
            ))
          ) : (
            <div className="empty-box">No applications yet.</div>
          )}
        </div>
      </section>
      ) : null}

      {show("payments") ? (
      <section className="section-block" id="payments">
        <div className="section-head">
          <div>
            <span className="eyebrow">Payments</span>
            <h3>Payment records</h3>
          </div>
        </div>
        <div className="table-list">
          {payments.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>{item.booking?.bookingId}</strong>
                <p>
                  {item.booking?.pickup} -&gt; {item.booking?.destination}
                </p>
                <span>
                  Rs {item.amount} | {item.paymentMethod} | {item.status} | {item.transactionId || "pending"}
                </span>
              </div>
              <span className="badge">{item.provider}</span>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("tickets") ? (
      <section className="section-block" id="tickets">
        <div className="section-head">
          <div>
            <span className="eyebrow">Support Tickets</span>
            <h3>User help desk</h3>
          </div>
        </div>
        <div className="table-list">
          {tickets.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>{item.subject}</strong>
                <p>{item.message}</p>
                <span>
                  {item.user?.name} | {item.user?.email}
                </span>
                <p>Status: {item.status}</p>
                <p>Admin note: {item.adminNote || "No note added yet."}</p>
                {item.notesHistory?.length ? (
                  <div className="history-stack">
                    {item.notesHistory.slice(0, 3).map((note, index) => (
                      <p key={`${item._id}-${index}`}>
                        {new Date(note.createdAt).toLocaleString()} - {note.status || "note"}: {note.note}
                      </p>
                    ))}
                  </div>
                ) : null}
                <textarea
                  rows="3"
                  placeholder="Add admin note"
                  value={ticketNotes[item._id] || ""}
                  onChange={(e) => setTicketNotes((current) => ({ ...current, [item._id]: e.target.value }))}
                />
              </div>
              <div className="table-actions">
                <button
                  className="mini-button"
                  type="button"
                  onClick={() => updateTicket(item._id, "open", ticketNotes[item._id])}
                >
                  Save Note
                </button>
                <button
                  className="mini-button"
                  type="button"
                  onClick={() => updateTicket(item._id, "in_progress", ticketNotes[item._id])}
                >
                  In Progress
                </button>
                <button
                  className="mini-button"
                  type="button"
                  onClick={() => updateTicket(item._id, "resolved", ticketNotes[item._id])}
                >
                  Resolve
                </button>
                <button
                  className="mini-button danger"
                  type="button"
                  onClick={() => updateTicket(item._id, "closed", ticketNotes[item._id])}
                >
                  Close
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("dashboard") ? (
      <section className="section-block" id="notifications">
        <div className="section-head">
          <div>
            <span className="eyebrow">Notifications</span>
            <h3>Platform alerts</h3>
          </div>
        </div>
        <div className="table-list">
          {notifications.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>{item.title}</strong>
                <p>{item.message}</p>
                <span>{item.type}</span>
              </div>
              <span className="badge">{item.audience}</span>
            </article>
          ))}
        </div>
      </section>
      ) : null}
      {show("dashboard") ? (
      <section className="section-block" id="blogs">
        <div className="section-head">
          <div>
            <span className="eyebrow">Blog System</span>
            <h3>SEO articles and travel posts</h3>
            <p>Create travel content, update SEO metadata, and manage featured blog posts from one clean editor.</p>
          </div>
          <div className="section-head-actions">
            <span className="listing-count">{blogs.length} posts</span>
          </div>
        </div>
        <form className="blog-editor" onSubmit={createBlog}>
          <div className="blog-editor-grid">
            <label className="blog-field blog-field-wide">
              <span>Title</span>
              <input placeholder="Post title" value={blogForm.title} onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })} />
            </label>
            <label className="blog-field">
              <span>Slug</span>
              <input placeholder="post-slug" value={blogForm.slug} onChange={(e) => setBlogForm({ ...blogForm, slug: e.target.value })} />
            </label>
            <label className="blog-field">
              <span>Category</span>
              <input placeholder="Travel Guides" value={blogForm.category} onChange={(e) => setBlogForm({ ...blogForm, category: e.target.value })} />
            </label>
            <label className="blog-field blog-field-wide">
              <span>Excerpt</span>
              <input placeholder="Short summary shown on cards" value={blogForm.excerpt} onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })} />
            </label>
            <label className="blog-field blog-field-wide">
              <span>Content</span>
              <textarea rows="6" placeholder="Article body" value={blogForm.content} onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })} />
            </label>
            <label className="blog-field blog-field-wide">
              <span>Cover Image URL</span>
              <input
                placeholder="https://..."
                value={blogForm.coverImage}
                onChange={(e) => setBlogForm({ ...blogForm, coverImage: e.target.value })}
              />
            </label>
            <label className="blog-field">
              <span>Upload Cover Image</span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const coverImage = await uploadFileToServer(file, "blog");
                  setBlogForm((current) => ({ ...current, coverImage }));
                  e.target.value = "";
                }}
              />
            </label>
            <label className="blog-field">
              <span>Tags</span>
              <input placeholder="comma separated" value={blogForm.tags} onChange={(e) => setBlogForm({ ...blogForm, tags: e.target.value })} />
            </label>
            <label className="blog-field">
              <span>SEO Title</span>
              <input placeholder="SEO title" value={blogForm.seoTitle} onChange={(e) => setBlogForm({ ...blogForm, seoTitle: e.target.value })} />
            </label>
            <label className="blog-field">
              <span>SEO Description</span>
              <input placeholder="SEO description" value={blogForm.seoDescription} onChange={(e) => setBlogForm({ ...blogForm, seoDescription: e.target.value })} />
            </label>
            <label className="blog-field">
              <span>Status</span>
              <select value={blogForm.published ? "true" : "false"} onChange={(e) => setBlogForm({ ...blogForm, published: e.target.value === "true" })}>
                <option value="true">Published</option>
                <option value="false">Draft</option>
              </select>
            </label>
            <label className="blog-field">
              <span>Visibility</span>
              <select value={blogForm.featured ? "true" : "false"} onChange={(e) => setBlogForm({ ...blogForm, featured: e.target.value === "true" })}>
                <option value="true">Featured</option>
                <option value="false">Normal</option>
              </select>
            </label>
          </div>
          <div className="blog-editor-actions">
            <button className="action-button" type="submit">
              {editingBlogId ? "Update Blog" : "Add Blog"}
            </button>
            {editingBlogId ? (
              <button
                className="mini-button"
                type="button"
                onClick={() => {
                  setEditingBlogId(null);
                  setBlogForm({
                    title: "",
                    slug: "",
                    category: "Travel Guides",
                    excerpt: "",
                    content: "",
                    coverImage: "",
                    tags: "",
                    seoTitle: "",
                    seoDescription: "",
                    published: true,
                    featured: false
                  });
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
        <div className="table-list">
          {blogs.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>{item.title}</strong>
                <p>{item.excerpt}</p>
                <span>
                  {item.category} | {item.published ? "Published" : "Draft"} | {item.featured ? "Featured" : "Normal"}
                </span>
              </div>
              <div className="table-actions">
                <button className="mini-button" type="button" onClick={() => editBlog(item)}>
                  Edit
                </button>
                <button className="mini-button" type="button" onClick={() => updateBlog(item._id, { featured: !item.featured })}>
                  Toggle Featured
                </button>
                <button className="mini-button" type="button" onClick={() => updateBlog(item._id, { published: !item.published })}>
                  Toggle Publish
                </button>
                <button className="mini-button danger" type="button" onClick={() => deleteBlog(item._id)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      ) : null}

      {show("dashboard") ? (
      <section className="section-block" id="reviews">
        <div className="section-head">
          <div>
            <span className="eyebrow">Review Moderation</span>
            <h3>Listing reviews</h3>
          </div>
        </div>
        <div className="rating-analytics">
          <article className="rating-summary-card">
            <span>Average Rating</span>
            <strong>{averageRating}/5</strong>
            <p>{reviews.length} total reviews</p>
          </article>
          <article className="rating-summary-card">
            <span>Approved</span>
            <strong>{approvedReviews}</strong>
            <p>Visible on the public site</p>
          </article>
          <article className="rating-summary-card">
            <span>Pending</span>
            <strong>{pendingReviews}</strong>
            <p>Waiting for admin review</p>
          </article>
        </div>
        <div className="rating-chart">
          {ratingDistribution.map((item) => {
            const max = Math.max(...ratingDistribution.map((entry) => entry.count), 1);
            const width = `${(item.count / max) * 100}%`;
            return (
              <div className="rating-bar-row" key={item.rating}>
                <span>{item.rating} star</span>
                <div className="rating-bar-track">
                  <div className="rating-bar-fill" style={{ width }} />
                </div>
                <strong>{item.count}</strong>
              </div>
            );
          })}
        </div>
        <div className="table-list">
          {reviews.map((item) => (
            <article className="list-row" key={item._id}>
              <div>
                <strong>{item.authorName}</strong>
                <p>
                  {item.listing?.name || "Unknown listing"} | Rating: {item.rating}
                </p>
                <span>{item.comment}</span>
                <textarea
                  rows="3"
                  className="admin-reply-input"
                  placeholder="Admin reply"
                  value={reviewReplies[item._id] ?? ""}
                  onChange={(e) => setReviewReplies((current) => ({ ...current, [item._id]: e.target.value }))}
                />
                {item.adminReply ? <span className="reply-hint">Current reply: {item.adminReply}</span> : null}
              </div>
              <div className="table-actions">
                <button className="mini-button" type="button" onClick={() => saveReviewReply(item._id)}>
                  Save Reply
                </button>
                <button className="mini-button" type="button" onClick={() => updateReview(item._id, "approved")}>
                  Approve
                </button>
                <button className="mini-button" type="button" onClick={() => updateReview(item._id, "pending")}>
                  Pending
                </button>
                <button className="mini-button danger" type="button" onClick={() => deleteReview(item._id)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      ) : null}
    </Shell>
  );
}

function AdminWebsite() {
  const { loading } = useAdminAuth();

  if (loading) {
    return <div className="loading-state">Loading admin panel...</div>;
  }

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<DashboardPage view="dashboard" />} />
      <Route path="/pricing" element={<DashboardPage view="pricing" />} />
      <Route path="/users" element={<DashboardPage view="users" />} />
      <Route path="/drivers" element={<DashboardPage view="drivers" />} />
      <Route path="/bookings" element={<DashboardPage view="bookings" />} />
      <Route path="/tables" element={<DashboardPage view="tables" />} />
      <Route path="/payments" element={<DashboardPage view="payments" />} />
      <Route path="/messages" element={<DashboardPage view="messages" />} />
      <Route path="/tickets" element={<DashboardPage view="tickets" />} />
        <Route path="/applications" element={<DashboardPage view="applications" />} />
      <Route path="/listings" element={<DashboardPage view="listings" />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default AdminWebsite;
