import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import api from "./api/client";
import driverApi from "./api/driverClient";
import { useAuth } from "./context/AuthContext";
import { useDriverAuth } from "./context/DriverAuthContext";
import { BusinessApplyPage, ContactPage, LegalDocument, SiteFooter } from "./LegalPages";
import RidePage from "./RidePage";
import NearbyExplorer from "./NearbyExplorer";

/**
 * Images uploaded from the admin site are stored in the shared database and
 * served from `/api/media/<id>`, which reaches the user backend through the same
 * proxy the rest of the API uses. Legacy values that hard-coded an admin-backend
 * host (`http://127.0.0.1:4001/uploads/...`) are rewritten to a relative path so
 * they no longer depend on the machine that performed the upload.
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

function initialsFor(name = "") {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "CO";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Renders listing media with a branded placeholder for both cases that used to
 * leave a hole in the layout: no image saved at all, and an image reference that
 * no longer resolves (for example an upload made before images were stored in
 * the shared database).
 */
function ListingImage({ sources = [], alt = "", className = "", label = "" }) {
  const src = pickBestMediaSrc(sources);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className={`media-placeholder ${className}`.trim()} role="img" aria-label={alt || "No image available"}>
        <span className="media-placeholder-initials">{initialsFor(label || alt)}</span>
        <span className="media-placeholder-text">Image coming soon</span>
      </div>
    );
  }

  return (
    <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
  );
}

const navGroups = [
  {
    label: "Explore",
    items: [
      { label: "Hotels", href: "/hotels" },
      { label: "Dharamshalas", href: "/dharamshalas" },
      { label: "Temples", href: "/temples" },
      { label: "Restaurants", href: "/restaurants" },
      { label: "Parikrama", href: "/parikrama" },
      { label: "Around Me", href: "/around-me" },
      { label: "Travel Guide", href: "/travel-guide" },
      { label: "Blog", href: "/blog" }
    ]
  },
  {
    label: "Bookings",
    items: [
      { label: "Profile", href: "/profile" },
      { label: "My Bookings", href: "/my-bookings" },
      { label: "Payments", href: "/payments" },
      { label: "Notifications", href: "/notifications" }
    ]
  },
  {
    label: "Drivers",
    items: [
      { label: "Driver Apply", href: "/driver-apply" },
      { label: "Driver Login", href: "/driver/login" },
      { label: "Become Driver", href: "/driver-apply" }
    ]
  }
];

const parikramaStops = [
  {
    id: "omkareshwar-temple",
    name: "Omkareshwar Temple",
    category: "Temple",
    lat: 22.242053,
    lng: 76.150682,
    description: "Main jyotirlinga point on Mandhata island.",
    guide:
      "Welcome to Omkareshwar Temple. This is the main spiritual center of the parikrama route and a sacred Jyotirlinga site.",
    mapsUrl: "https://www.google.com/maps?q=22.242053,76.150682"
  },
  {
    id: "suspension-bridge",
    name: "Suspension Bridge",
    category: "View Point",
    lat: 22.24412,
    lng: 76.15145,
    description: "Bridge view point connecting the river crossing.",
    guide:
      "You have reached the suspension bridge. Pause here for a river view and the moving connection between the island and the mainland.",
    mapsUrl: "https://www.google.com/maps?q=22.24412,76.15145"
  },
  {
    id: "mamleshwar-temple",
    name: "Mamleshwar Temple",
    category: "Temple",
    lat: 22.23942,
    lng: 76.14772,
    description: "Ancient counterpart temple on the river bank.",
    guide:
      "This is Mamleshwar Temple, one of the most important sacred stops on the Omkareshwar pilgrimage circuit.",
    mapsUrl: "https://www.google.com/maps?q=22.23942,76.14772"
  },
  {
    id: "gauri-somnath",
    name: "Gauri Somnath Temple",
    category: "Temple",
    lat: 22.23692,
    lng: 76.14592,
    description: "Popular devotional stop on the parikrama route.",
    guide:
      "You have arrived at Gauri Somnath Temple. Offer a quiet prayer and collect your route stamp here.",
    mapsUrl: "https://www.google.com/maps?q=22.23692,76.14592"
  },
  {
    id: "siddhanath-temple",
    name: "Siddhanath Temple",
    category: "Temple",
    lat: 22.24092,
    lng: 76.15418,
    description: "Historic temple point with strong local pilgrimage value.",
    guide:
      "Welcome to Siddhanath Temple. This is one of the key parikrama stops and a great place for audio guidance.",
    mapsUrl: "https://www.google.com/maps?q=22.24092,76.15418"
  },
  {
    id: "narmada-ghat",
    name: "Narmada Ghat",
    category: "Ghat",
    lat: 22.24506,
    lng: 76.15398,
    description: "River-side pause point for darshan and photography.",
    guide:
      "You have reached Narmada Ghat. Take a moment for the river view and complete your last stamp if you are nearby.",
    mapsUrl: "https://www.google.com/maps?q=22.24506,76.15398"
  }
];

const parikramaServices = [
  "Temples",
  "Toilets",
  "Water",
  "Food",
  "Parking",
  "Medical",
  "Photo Spots"
];

function haversineDistanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const root = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(root)));
}

function formatMeters(value) {
  if (!Number.isFinite(value)) return "--";
  if (value < 1000) return `${Math.round(value)} m`;
  return `${(value / 1000).toFixed(2)} km`;
}

function buildParikramaCertificatePdf({ name, visitedCount, totalCount, completedAt }) {
  const safeLines = [
    "Omkareshwar Parikrama Certificate",
    `Traveler: ${name || "Guest Traveler"}`,
    `Completed route stops: ${visitedCount} of ${totalCount}`,
    `Completion time: ${completedAt}`,
    "Chalo Omkareshwar - Live Parikrama Journey",
    "Thank you for completing the sacred circuit."
  ];

  const esc = (text) => String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const contentLines = [
    "BT",
    "/F1 24 Tf",
    "72 770 Td",
    `(${esc(safeLines[0])}) Tj`,
    "/F1 14 Tf",
    "0 -42 Td",
    ...safeLines.slice(1).flatMap((line, index) => {
      const step = index === 0 ? -28 : -22;
      return ["T*", `(${esc(line)}) Tj`, `0 ${step} Td`];
    }),
    "ET"
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${contentLines.length} >>\nstream\n${contentLines}\nendstream`
  ];

  const header = "%PDF-1.4\n";
  const objectStrings = objects.map((object, index) => `${index + 1} 0 obj\n${object}\nendobj\n`);
  let offset = header.length;
  const offsets = objectStrings.map((object) => {
    const current = offset;
    offset += object.length;
    return current;
  });
  const xrefStart = offset;
  const xref = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.map((item) => `${String(item).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefStart),
    "%%EOF"
  ].join("\n");

  return new Blob([header, ...objectStrings, xref], { type: "application/pdf" });
}

function speakGuide(text) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.95;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
  return true;
}

function NavDropdown({ label, items }) {
  return (
    <div className="nav-dropdown nav-dropdown-static">
      <div className="nav-dropdown-label">{label}</div>
      <div className="nav-dropdown-menu">
        {items.map((item) => (
          <Link key={`${item.label}-${item.href}`} to={item.href}>
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function ResponsiveNavMenu({ navGroups, openGroup, setOpenGroup, onNavigate, mobile = false, menuOpen = true, hideRide = false }) {
  const closeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const handleToggle = (label) => {
    setOpenGroup((current) => (current === label ? "" : label));
  };

  const handleOpen = (label) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    setOpenGroup(label);
  };

  const handleClose = (label) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      setOpenGroup((current) => (current === label ? "" : current));
    }, 160);
  };

  return (
    <div className={`nav-shell ${mobile ? "mobile" : "desktop"} ${menuOpen ? "open" : ""}`}>
      <Link to="/" onClick={onNavigate}>
        Home
      </Link>
      {hideRide ? null : <Link to="/ride" onClick={onNavigate}>
        Book Ride
      </Link>}
      {navGroups.map((group) => {
        const isOpen = openGroup === group.label;
        return (
          <div
            key={group.label}
            className={`nav-dropdown ${mobile ? "mobile" : "desktop"} ${isOpen ? "open" : ""}`}
            onMouseEnter={mobile ? undefined : () => handleOpen(group.label)}
            onMouseLeave={mobile ? undefined : () => handleClose(group.label)}
          >
            <button className="nav-dropdown-trigger" type="button" onClick={() => handleToggle(group.label)}>
              {group.label}
              <span className="nav-caret">▾</span>
            </button>
            <div
              className="nav-dropdown-menu"
              onMouseEnter={mobile ? undefined : () => handleOpen(group.label)}
              onMouseLeave={mobile ? undefined : () => handleClose(group.label)}
            >
              {group.items.map((item) => (
                <Link key={`${item.label}-${item.href}`} to={item.href} onClick={onNavigate}>
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const blogPosts = [
  {
    slug: "best-hotels-near-omkareshwar-temple",
    title: "Best Hotels Near Omkareshwar Temple",
    category: "Hotel Recommendations",
    description: "A practical guide to comfortable stays near temple access and river-side points.",
    body: "Choose hotels near the temple ghat if you want quick access, family-friendly service and short travel time."
  },
  {
    slug: "complete-omkareshwar-travel-guide",
    title: "Complete Omkareshwar Travel Guide",
    category: "Travel Guides",
    description: "Plan your pilgrimage with route ideas, transport tips and must-visit places.",
    body: "Start early, keep cash and digital payment ready, and use the ride booking system for last-mile movement."
  },
  {
    slug: "temple-timings-in-omkareshwar",
    title: "Temple Timings in Omkareshwar",
    category: "Temple Information",
    description: "Useful temple timing overview for pilgrims.",
    body: "Morning darshan, aarti windows and festival timings can change seasonally, so always verify on the listing detail page."
  }
];


const BANNERS = {
  "/hotels": { image: "/images/ghat-evening.jpg", line: "stays for every budget" },
  "/dharamshalas": { image: "/images/narmada-view.jpg", line: "simple, trusted pilgrim stays" },
  "/temples": { image: "/images/temple-main.jpg", line: "darshan, timings and stories" },
  "/restaurants": { image: "/images/thali.jpg", line: "local flavours by the Narmada" },
  "/parikrama": { image: "/images/gomukh-ghat.jpg", line: "walk the sacred circuit" },
  "/around-me": { image: "/images/narmada.jpg", line: "what is close to you right now" },
  "/travel-guide": { image: "/images/mamleshwar.jpg", line: "plan your pilgrimage" },
  "/attractions": { image: "/images/dam.jpg", line: "beyond the temple" },
  "/blog": { image: "/images/siddhnath.jpg", line: "stories and tips" }
};

/** Photo banner on the discovery pages: big title, slow parallax, and the back button. */
function PageBanner({ title, image, line, onBack }) {
  const ref = useRef(null);
  useHeroParallax(ref);
  return (
    <section className="page-banner" ref={ref}>
      <img className="page-banner-image" src={image} alt="" />
      <div className="page-banner-shade" />
      <button className="back-button page-banner-back" type="button" onClick={onBack}>
        Back
      </button>
      <div className="page-banner-copy">
        <h1>{title}</h1>
        <p>
          <span>{line}</span>
        </p>
      </div>
    </section>
  );
}

/**
 * Site-wide scroll reveal: cards and section headings fade up as they enter the screen on every page
 * (except Home, which does its own). New elements that appear later (after data loads) are picked up too.
 */
function useSiteReveal(pathname) {
  useEffect(() => {
    if (pathname === "/") return undefined;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") return undefined;
    const SELECTOR = ".info-card, .section-heading, .feature-card";
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -5% 0px" }
    );
    const tag = (root) => {
      const found = root.matches?.(SELECTOR) ? [root] : [];
      root.querySelectorAll?.(SELECTOR).forEach((node) => found.push(node));
      found.forEach((node, index) => {
        if (node.classList.contains("in")) return;
        if (!node.hasAttribute("data-reveal")) {
          node.setAttribute("data-reveal", "");
          node.style.setProperty("--d", `${(index % 6) * 60}ms`);
        }
        // Observing twice is harmless, and it matters: the effect can run again (StrictMode) with fresh observers.
        io.observe(node);
      });
    };
    tag(document.body);
    const mo = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => node.nodeType === 1 && tag(node)));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);
}

function WebsiteShell({ children }) {
  const { user, logout } = useAuth();
  const { driver, logout: driverLogout } = useDriverAuth();
  const [openGroup, setOpenGroup] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navWrapRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const canGoBack = typeof window !== "undefined" && window.history.length > 1;
  useSiteReveal(location.pathname);
  const pageTitleMap = {
    "/": "Home",
    "/account": "My Account",
    "/profile": "Profile",
    "/my-bookings": "My Bookings",
    "/payments": "Payments",
    "/notifications": "Notifications",
    "/driver-apply": "Driver Apply",
    "/driver/login": "Driver Login",
    "/driver/forgot-password": "Reset driver password",
    "/driver/dashboard": "Driver Dashboard",
    "/ride": "Book a ride",
    "/privacy": "Privacy Policy",
    "/terms": "Terms & Conditions",
    "/refund-policy": "Refund & Cancellation",
    "/contact": "Contact us",
    "/list-your-business": "List your business",
    "/login": "Login",
    "/register": "Register",
    "/hotels": "Hotels",
    "/dharamshalas": "Dharamshalas",
    "/temples": "Temples",
    "/restaurants": "Restaurants",
    "/parikrama": "Parikrama",
    "/around-me": "Around Me",
    "/travel-guide": "Travel Guide",
    "/blog": "Blog"
  };
  // Detail pages (a hotel, a temple, a blog post) set document.title through useSeo,
  // so the page bar follows it and shows the real name instead of a generic label.
  const [docTitle, setDocTitle] = useState(() => (typeof document !== "undefined" ? document.title : ""));
  useEffect(() => {
    const titleEl = document.querySelector("title");
    if (!titleEl) return undefined;
    const update = () => setDocTitle(document.title);
    update();
    const observer = new MutationObserver(update);
    observer.observe(titleEl, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const dynamicTitle = String(docTitle || "").split(" | ")[0].trim();
  const pageTitle =
    pageTitleMap[location.pathname] ||
    (dynamicTitle && dynamicTitle !== "Chalo Omkareshwar" ? dynamicTitle : "Chalo Omkareshwar");

  useEffect(() => {
    const onClickOutside = (event) => {
      if (navWrapRef.current && !navWrapRef.current.contains(event.target)) {
        setOpenGroup("");
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) {
      setOpenGroup("");
    }
  }, [mobileMenuOpen]);

  const closeMenus = () => {
    setOpenGroup("");
    setMobileMenuOpen(false);
  };

  // A driver account and a traveller account are separate logins. Only the menu of the one being used is
  // shown; if both happen to be signed in, the page decides (driver pages -> driver menu, everything else -> traveller menu).
  const onDriverArea = location.pathname.startsWith("/driver/") && location.pathname !== "/driver/login";
  const mode = driver && user ? (onDriverArea ? "driver" : "user") : driver ? "driver" : user ? "user" : "guest";
  const showDriver = mode === "driver";
  const showUser = mode === "user";
  const visibleNavGroups =
    mode === "driver"
      ? navGroups.filter((group) => group.label === "Explore")
      : mode === "user"
        ? navGroups.map((group) => (group.label === "Drivers" ? { ...group, items: group.items.filter((item) => item.label === "Become Driver") } : group))
        : navGroups.filter((group) => group.label !== "Bookings");

  return (
    <div>
      <ScrollProgress />
      <header className="topbar" ref={navWrapRef}>
        <div className="brand">
          <div className="brand-mark">CO</div>
          <div>
            <div className="brand-title">Chalo Omkareshwar</div>
          </div>
        </div>
        <button className="hamburger-button" type="button" onClick={() => setMobileMenuOpen((current) => !current)}>
          <span />
          <span />
          <span />
        </button>
        <nav className="nav desktop-nav">
          <ResponsiveNavMenu hideRide={showDriver} navGroups={visibleNavGroups} openGroup={openGroup} setOpenGroup={setOpenGroup} onNavigate={closeMenus} />
        </nav>
        <div className="header-actions">
          {showDriver ? (
            <>
              <Link className="ghost-button" to="/driver/dashboard">
                Driver Dashboard
              </Link>
              <button className="primary-button" onClick={driverLogout}>
                Driver Logout
              </button>
            </>
          ) : null}
          {showUser ? (
            <>
              <Link className="ghost-button" to="/account">
                My Account
              </Link>
              <button className="primary-button" onClick={logout}>
                Logout
              </button>
            </>
          ) : showDriver ? null : (
            <>
              <Link className="ghost-button" to="/login">
                Login
              </Link>
              <Link className="primary-button" to="/register">
                Register
              </Link>
            </>
          )}
        </div>
        <div className={`mobile-drawer ${mobileMenuOpen ? "open" : ""}`}>
          <ResponsiveNavMenu
            hideRide={showDriver}
            navGroups={visibleNavGroups}
            openGroup={openGroup}
            setOpenGroup={setOpenGroup}
            onNavigate={closeMenus}
            mobile
            menuOpen={mobileMenuOpen}
          />
          <div className="mobile-action-stack">
            {showDriver ? (
              <>
                <Link className="ghost-button" to="/driver/dashboard" onClick={closeMenus}>
                  Driver Dashboard
                </Link>
                <button className="primary-button" onClick={driverLogout}>
                  Driver Logout
                </button>
              </>
            ) : null}
            {showUser ? (
              <>
                <Link className="ghost-button" to="/account" onClick={closeMenus}>
                  My Account
                </Link>
                <button className="primary-button" onClick={logout}>
                  Logout
                </button>
              </>
            ) : showDriver ? null : (
              <>
                <Link className="ghost-button" to="/login" onClick={closeMenus}>
                  Login
                </Link>
                <Link className="primary-button" to="/register" onClick={closeMenus}>
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      {/* The home page leads with a full-bleed hero, so a "back to home" bar
          above it would be both redundant and visually in the way. */}
      {location.pathname === "/" ? null : BANNERS[location.pathname] ? (
        <PageBanner
          title={pageTitle}
          image={BANNERS[location.pathname].image}
          line={BANNERS[location.pathname].line}
          onBack={() => (canGoBack ? navigate(-1) : navigate("/"))}
        />
      ) : (
        <div className="user-pagebar">
          <button
            className="back-button"
            type="button"
            onClick={() => {
              if (canGoBack) {
                navigate(-1);
                return;
              }
              navigate("/");
            }}
          >
            Back
          </button>
          <div className="user-page-title">
            <span className="eyebrow">Explore</span>
            <strong>{pageTitle}</strong>
          </div>
        </div>
      )}
      <div className="route-fade" key={location.pathname}>
        {children}
      </div>
      <SiteFooter />
    </div>
  );
}

function LegalRoute({ page }) {
  return (
    <WebsiteShell>
      <LegalDocument page={page} />
    </WebsiteShell>
  );
}

function RideRoute() {
  const { user } = useAuth();
  const { qr } = usePaymentOptions();
  const here = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: here.pathname }} />;
  return (
    <WebsiteShell>
      <RidePage qr={qr} QrPaymentPanel={QrPaymentPanel} />
    </WebsiteShell>
  );
}

function BusinessRoute() {
  return (
    <WebsiteShell>
      <BusinessApplyPage />
    </WebsiteShell>
  );
}

function ContactRoute() {
  return (
    <WebsiteShell>
      <ContactPage />
    </WebsiteShell>
  );
}

function SectionHeading({ eyebrow, title, subtitle }) {
  return (
    <div className="section-heading">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

function useSeo(title, description, schema) {
  useEffect(() => {
    if (title) document.title = title;

    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = description || "";

    const existing = document.querySelector('script[data-seo-schema="true"]');
    if (existing) existing.remove();

    if (schema) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute("data-seo-schema", "true");
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    }

    return () => {
      const current = document.querySelector('script[data-seo-schema="true"]');
      if (current) current.remove();
    };
  }, [title, description, schema]);
}


/** Fades elements in as they scroll into view. Elements opt in with the data-reveal attribute. */
function useReveal(dependency) {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll("[data-reveal]:not(.in)"));
    if (!nodes.length) return undefined;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") {
      nodes.forEach((node) => node.classList.add("in"));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [dependency]);
}

/** Moves the hero content slightly slower than the page while scrolling (a calm parallax). */
function useHeroParallax(ref) {
  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.min(window.scrollY, 900);
      node.style.setProperty("--py", `${Math.round(y * 0.25)}px`);
      node.style.setProperty("--fade", String(Math.max(0, 1 - y / 700)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
}


const ROTATING_WORDS = ["Temples", "Narmada Ghats", "Stays", "Local Food", "Rides"];

function RotatingWord() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = setInterval(() => setIndex((current) => (current + 1) % ROTATING_WORDS.length), 2600);
    return () => clearInterval(timer);
  }, []);
  return (
    <p className="hero-rotator" aria-live="off">
      Discover <b key={index}>{ROTATING_WORDS[index]}</b>
    </p>
  );
}

/** A thin bar at the top of the page that fills as the visitor scrolls. */
function ScrollProgress() {
  const barRef = useRef(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <div className="scroll-progress" ref={barRef} aria-hidden="true" />;
}

const MARQUEE_PLACES = ["Omkareshwar Jyotirlinga", "Mamleshwar Temple", "Siddhnath Temple", "Gomukh Ghat", "Narmada Aarti", "Omkareshwar Dam", "Parikrama Path", "Kajal Rani Cave", "Gajanan Maharaj Temple"];

function PlacesMarquee() {
  const row = [...MARQUEE_PLACES, ...MARQUEE_PLACES];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {row.map((name, index) => (
          <span key={`${name}-${index}`}>{name}</span>
        ))}
      </div>
    </div>
  );
}


/**
 * Endless slider of photo cards: drifts left on its own, pauses on hover or touch, and can be moved by hand
 * with the arrows, a swipe, the trackpad or the mouse wheel. The cards are listed twice so it loops seamlessly.
 */
function PhotoSlider({ items }) {
  const scroller = useRef(null);
  const hold = useRef(0);
  const hovering = useRef(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let started = false;
    let position = 0;
    const setSpan = () => {
      // One full set of cards = distance from the first card to the first card of the next set.
      const cards = el.getElementsByClassName("photo-card");
      const count = cards.length / 3;
      return count >= 1 ? cards[count].offsetLeft - cards[0].offsetLeft : 0;
    };
    const tick = () => {
      const span = setSpan();
      if (span > 0) {
        if (!started) {
          // Start on the middle copy so there is room to scroll both ways.
          el.scrollLeft = span;
          position = span;
          started = true;
        }
        const busy = reduce || hovering.current || Date.now() < hold.current;
        if (busy) {
          // Hands off: let the visitor's own scroll (arrows, swipe, wheel) run untouched.
          position = el.scrollLeft;
        } else {
          position += 0.7;
          el.scrollLeft = position;
          position = el.scrollLeft > 0 ? Math.max(position, el.scrollLeft) : position;
        }
        // Jump by one whole set when near either edge; the cards look identical, so nobody sees it.
        if (el.scrollLeft >= span * 1.5) {
          el.scrollLeft -= span;
          position = el.scrollLeft;
        } else if (el.scrollLeft < span * 0.5) {
          el.scrollLeft += span;
          position = el.scrollLeft;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const move = (direction) => {
    const el = scroller.current;
    if (!el) return;
    hold.current = Date.now() + 2500;
    const step = (el.querySelector(".photo-card")?.offsetWidth || 260) + 18;
    el.scrollBy({ left: direction * step * 2, behavior: "smooth" });
  };

  const pause = () => {
    hold.current = Date.now() + 2500;
  };

  return (
    <div className="photo-slider-wrap" data-reveal>
      <button type="button" className="slider-arrow left" aria-label="Scroll left" onClick={() => move(-1)}>
        &#8249;
      </button>
      <div
        className="photo-slider"
        ref={scroller}
        onMouseEnter={() => (hovering.current = true)}
        onMouseLeave={() => (hovering.current = false)}
        onTouchStart={pause}
        onWheel={pause}
        onPointerDown={pause}
      >
        <div className="photo-slider-track">
          {[0, 1, 2].flatMap((copy) =>
            items.map((item) => {
              const look = CATEGORY_LOOK[item.key] || { to: `/category/${item.key}`, image: "/images/narmada.jpg", blurb: "Discover more" };
              return (
                <Link className="photo-card" key={`${copy}-${item.key}`} to={look.to} tabIndex={copy === 1 ? 0 : -1} aria-hidden={copy === 1 ? undefined : "true"} draggable={false}>
                  <img src={look.image} alt="" loading="lazy" draggable={false} />
                  <div className="photo-card-body">
                    <h3>{item.title}</h3>
                    <p>{look.blurb}</p>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
      <button type="button" className="slider-arrow right" aria-label="Scroll right" onClick={() => move(1)}>
        &#8250;
      </button>
    </div>
  );
}


const STAY_TABS = [
  { key: "all", label: "All", types: ["hotel", "dharamshala", "restaurant", "temple", "service"] },
  { key: "stay", label: "Stays", types: ["hotel", "dharamshala"] },
  { key: "food", label: "Food", types: ["restaurant"] },
  { key: "temple", label: "Temples", types: ["temple"] },
  { key: "service", label: "Services", types: ["service"] }
];
const TYPE_LABEL = { hotel: "Hotel", dharamshala: "Dharamshala", restaurant: "Restaurant", temple: "Temple", service: "Service" };

function detailLink(item) {
  const base = { hotel: "/hotels", dharamshala: "/dharamshalas", restaurant: "/restaurants", temple: "/temples" }[item.type];
  if (base && item.slug) return `${base}/${item.slug}`;
  return /ride/i.test(item.name) ? "/ride" : "/contact";
}

/** Stays & Services on the home page: filter chips and big photo cards that re-animate on every filter change. */
function StaysShowcase({ items }) {
  const [tab, setTab] = useState("all");
  const active = STAY_TABS.find((t) => t.key === tab) || STAY_TABS[0];
  const list = (items || [])
    .filter((item) => active.types.includes(item.type))
    // Listings that have a photo come first so the section always looks complete.
    .sort((a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl)))
    .slice(0, 8);
  const counts = Object.fromEntries(STAY_TABS.map((t) => [t.key, (items || []).filter((item) => t.types.includes(item.type)).length]));

  if (!items?.length) return <div className="empty-state">No featured listings yet.</div>;

  return (
    <div className="stays">
      <div className="stay-tabs" role="tablist" data-reveal>
        {STAY_TABS.filter((t) => counts[t.key] > 0).map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            {t.label}
            <b>{counts[t.key]}</b>
          </button>
        ))}
      </div>
      <div className="stay-grid" key={tab}>
        {list.map((item, index) => (
          <Link className="stay-card" key={item._id} to={detailLink(item)} style={{ "--i": index }}>
            <div className="stay-photo">
              <ListingImage sources={[item.imageUrl, ...(item.gallery || [])]} alt={item.name} label={item.name} />
              <span className="stay-type">{TYPE_LABEL[item.type] || item.type}</span>
              {item.rating ? <span className="stay-rating">&#9733; {Number(item.rating).toFixed(1)}</span> : null}
            </div>
            <div className="stay-body">
              <h3>{item.name}</h3>
              <p className="stay-where">{item.location || item.city}</p>
              <p className="stay-desc">{item.description}</p>
              <div className="stay-foot">
                <strong>{Number(item.price) > 0 ? `Rs ${item.price}` : item.priceRange || "Free"}</strong>
                <span className="stay-go">
                  View <i>&rarr;</i>
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}


/** Popular routes as tickets: From -> To with a travelling dot, the price and a booking button. */
function RouteTickets({ items }) {
  if (!items?.length) return <div className="empty-state">No routes available yet.</div>;
  return (
    <div className="route-grid">
      {items.map((item, index) => {
        const parts = String(item.name || "").split(/\s+to\s+/i);
        const isRoute = parts.length === 2;
        return (
          <article className="route-ticket" key={item._id || item.name} data-reveal style={{ "--d": `${(index % 4) * 80}ms` }}>
            <div className="route-top">
              <span className="route-kind">{item.category || (isRoute ? "Route" : item.type)}</span>
              {item.rating ? <span className="route-rating">&#9733; {Number(item.rating).toFixed(1)}</span> : null}
            </div>
            {isRoute ? (
              <div className="route-path">
                <div className="route-stop">
                  <small>From</small>
                  <strong>{parts[0]}</strong>
                </div>
                <div className="route-line" aria-hidden="true">
                  <i />
                </div>
                <div className="route-stop end">
                  <small>To</small>
                  <strong>{parts[1]}</strong>
                </div>
              </div>
            ) : (
              <h3 className="route-title">{item.name}</h3>
            )}
            <p className="route-desc">{item.description}</p>
            <div className="route-bottom">
              <div>
                <small>{Number(item.price) > 0 ? "Fare from" : "Cost"}</small>
                <strong>{Number(item.price) > 0 ? `Rs ${item.price}` : "Free"}</strong>
              </div>
              <Link className="route-book" to={/assistance|support|help/i.test(item.name) ? "/contact" : "/ride"}>
                {/assistance|support|help/i.test(item.name) ? "Contact" : "Book this route"}
                <i>&rarr;</i>
              </Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function BigHeading({ title, subtitle, tone = "blue" }) {
  return (
    <div className={`big-heading ${tone}`} data-reveal>
      <h2>{title}</h2>
      {subtitle ? (
        <p>
          <span>{subtitle}</span>
        </p>
      ) : null}
    </div>
  );
}

const HERO_TABS = [
  { label: "Book a Ride", to: "/ride" },
  { label: "Stay", to: "/hotels" },
  { label: "Temples", to: "/temples" },
  { label: "Food", to: "/restaurants" },
  { label: "Parikrama", to: "/parikrama" },
  { label: "Around Me", to: "/around-me" }
];

const CATEGORY_LOOK = {
  hotel: { to: "/hotels", image: "/images/ghat-evening.jpg", blurb: "Hotels for every budget" },
  dharamshala: { to: "/dharamshalas", image: "/images/narmada-view.jpg", blurb: "Simple, trusted stays" },
  temple: { to: "/temples", image: "/images/temple-main.jpg", blurb: "Darshan and timings" },
  restaurant: { to: "/restaurants", image: "/images/thali.jpg", blurb: "Local thali and more" },
  guide: { to: "/travel-guide", image: "/images/gomukh-ghat.jpg", blurb: "Plan your pilgrimage" },
  attraction: { to: "/attractions", image: "/images/dam.jpg", blurb: "Beyond the temple" }
};
const DEFAULT_CATEGORIES = ["temple", "hotel", "restaurant", "dharamshala", "guide", "attraction"].map((key) => ({
  key,
  title: { temple: "Temples", hotel: "Hotels", restaurant: "Restaurants", dharamshala: "Dharamshalas", guide: "Travel Guide", attraction: "Attractions" }[key]
}));

function Hero({ featured }) {
  const visualItems = (featured || []).slice(0, 4);
  const heroRef = useRef(null);
  useHeroParallax(heroRef);

  return (
    <section className="hero" ref={heroRef}>
      <video
        className="hero-background-video"
        src="/videos/hero-river.mp4"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
      />
      <div className="hero-background-overlay" />
      <div className="hero-copy">
        <span className="pill">Premium local travel platform</span>
        <h1>Travel Smarter with Chalo Omkareshwar</h1>
        <RotatingWord />
        <p>
          Book rides, discover hotels, explore temples, and connect with local businesses through one trusted
          Omkareshwar platform.
        </p>
        <div className="hero-actions">
          <Link className="primary-button" to="/ride">
            Book Ride
          </Link>
          <Link className="ghost-button" to="/parikrama">
            Start Parikrama
          </Link>
          <Link className="ghost-button" to="/around-me">
            Around Me
          </Link>
          <Link className="ghost-button" to="/driver-apply">
            Become Driver
          </Link>
          <a className="ghost-button" href="#explore">
            Explore Omkareshwar
          </a>
        </div>
        <div className="hero-stats">
          <div>
            <strong>Live</strong>
            <span>Driver tracking</span>
          </div>
          <div>
            <strong>Cash / QR</strong>
            <span>Pay your way</span>
          </div>
          <div>
            <strong>Email</strong>
            <span>Booking updates</span>
          </div>
        </div>
      </div>
      <div className="hero-panel">
        <div className="glass-card booking-card">
          <h3>Quick Ride Booking</h3>
          <p>Plan the route in seconds, get fare estimate and live travel tracking.</p>
          <BookingWidget />
        </div>
        <div className="feature-stack">
          {visualItems.map((item) => (
            <article className="mini-card mini-card-media" key={item._id || item.name}>
              <div className="mini-card-image">
                <ListingImage
                  sources={[item.imageUrl, ...(item.gallery || [])]}
                  alt={item.name}
                  label={item.name}
                />
              </div>
              <div>
                <span>{item.type}</span>
                <h4>{item.name}</h4>
                <p>{item.location}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
      <nav className="hero-tabs" aria-label="Quick links">
        {HERO_TABS.map((tab) => (
          <Link key={tab.to} to={tab.to}>
            {tab.label}
          </Link>
        ))}
      </nav>
    </section>
  );
}

const FALLBACK_PAYMENT_OPTIONS = [
  {
    value: "cash",
    label: "Pay cash",
    description: "Pay the driver in cash after the ride, or pay at the restaurant.",
    available: true
  },
  {
    value: "online",
    label: "Pay online",
    description: "UPI, cards and net banking through our payment gateway.",
    available: false,
    comingSoon: true
  }
];

/**
 * The backend decides which payment options are open right now: cash, the
 * admin's QR code (only once it has been uploaded) and the gateway (coming soon).
 */
function usePaymentOptions() {
  const [config, setConfig] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/payments/config")
      .then((response) => {
        if (!cancelled) setConfig(response.data);
      })
      .catch(() => {
        if (!cancelled) setConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    options: config?.options || FALLBACK_PAYMENT_OPTIONS,
    qr: config?.qr || null
  };
}

function requestCurrentPosition({ timeout = 10000 } = {}) {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 0 }
    );
  });
}

/**
 * Keeps the assigned driver's map pin current by pushing the rider's position
 * to the API while a ride is still in progress.
 */
function useLiveLocationReporter(bookingId, active) {
  useEffect(() => {
    if (!bookingId || !active) return undefined;
    if (typeof navigator === "undefined" || !navigator.geolocation) return undefined;

    let stopped = false;
    let lastSentAt = 0;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        // The API only needs a fresh pin, not every sensor tick.
        if (stopped || now - lastSentAt < 15000) return;
        lastSentAt = now;

        api
          .patch(`/bookings/${bookingId}/location`, {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy
          })
          .catch(() => {
            /* a dropped position update must not disturb the page */
          });
      },
      () => {
        /* rider declined or the sensor is unavailable */
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );

    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [bookingId, active]);
}

function PaymentChoiceField({ value, onChange, options, name = "paymentMethod" }) {
  return (
    <fieldset className="payment-choice">
      <legend>Payment method</legend>
      {options.map((option) => {
        const disabled = option.available === false;
        return (
          <label
            key={option.value}
            className={`payment-option ${value === option.value ? "selected" : ""} ${disabled ? "disabled" : ""}`.trim()}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
            />
            <span className="payment-option-body">
              <span className="payment-option-label">
                {option.label}
                {option.comingSoon ? <em className="payment-option-flag soon">Coming soon</em> : null}
              </span>
              <span className="payment-option-description">{option.description}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/**
 * Shows the business QR code the admin uploaded. The customer scans it with any
 * UPI app, then types the transaction (UTR) number so the team can match the payment.
 */
function QrPaymentPanel({ qr, amount, bookingId, kind = "ride", reference = "", paid = false, onReported }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState("success");
  const [copied, setCopied] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [submittedRef, setSubmittedRef] = useState("");

  if (!qr) return null;
  const shownReference = reference || submittedRef;

  const upiLink = qr.upiId
    ? `upi://pay?pa=${encodeURIComponent(qr.upiId)}&pn=${encodeURIComponent(qr.payeeName || "Chalo Omkareshwar")}` +
      `&am=${Number(amount) || ""}&cu=INR&tn=${encodeURIComponent(bookingId)}`
    : "";

  const copyUpi = async () => {
    try {
      await navigator.clipboard.writeText(qr.upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard is not available on insecure origins */
    }
  };

  const submitReference = async () => {
    try {
      setBusy(true);
      setMessage("");
      const path =
        kind === "table" ? `/table-bookings/${bookingId}/payment-reference` : `/bookings/${bookingId}/payment-reference`;
      const { data } = await api.patch(path, { reference: value });
      setTone("success");
      setMessage(data.message || "Thanks! We will confirm your payment shortly.");
      setSubmittedRef(value.trim());
      setValue("");
      onReported?.();
    } catch (error) {
      setTone("error");
      setMessage(error.response?.data?.message || "Unable to save the reference.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="qr-panel">
      <div className="qr-panel-head">
        <strong>Pay Rs {amount}</strong>
        <span>Scan with any UPI app (GPay, PhonePe, Paytm, BHIM)</span>
      </div>
      <div className="qr-panel-body">
        {imageFailed ? (
          <div className="qr-panel-image qr-panel-missing">QR code unavailable</div>
        ) : (
          <img
            className="qr-panel-image"
            src={resolveMediaSrc(qr.imageUrl)}
            alt="Payment QR code"
            onError={() => setImageFailed(true)}
          />
        )}
        <div className="qr-panel-details">
          {qr.payeeName ? (
            <p>
              <span>Pay to</span>
              <strong>{qr.payeeName}</strong>
            </p>
          ) : null}
          {qr.upiId ? (
            <p>
              <span>UPI ID</span>
              <strong>
                {qr.upiId}{" "}
                <button className="link-button" type="button" onClick={copyUpi}>
                  {copied ? "Copied" : "Copy"}
                </button>
              </strong>
            </p>
          ) : null}
          {qr.instructions ? <p className="qr-panel-note">{qr.instructions}</p> : null}
          {upiLink ? (
            <a className="ghost-button qr-panel-upi" href={upiLink}>
              Open UPI app
            </a>
          ) : null}
        </div>
      </div>

      {paid ? (
        <p className="status-line">Payment received. Thank you!</p>
      ) : shownReference ? (
        <p className="status-line">
          Payment reference <strong>{shownReference}</strong> submitted. We will confirm it shortly.
        </p>
      ) : (
        <div className="qr-panel-confirm">
          <label className="field">
            <span>After paying, enter the transaction / UTR number</span>
            <input
              placeholder="e.g. 4281 9376 5520"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={busy}
            />
          </label>
          <button className="primary-button" type="button" onClick={submitReference} disabled={busy || value.trim().length < 6}>
            {busy ? "Saving..." : "I have paid"}
          </button>
        </div>
      )}
      {message ? <p className={`status-line ${tone === "error" ? "error" : ""}`}>{message}</p> : null}
    </div>
  );
}

/**
 * While a driver has an accepted ride, keeps the rider's tracking map current by
 * pushing the driver's phone position to the API every few seconds.
 */
function useDriverLocationReporter(bookingIds, active) {
  const key = (bookingIds || []).join(",");

  useEffect(() => {
    if (!key || !active) return undefined;
    if (typeof navigator === "undefined" || !navigator.geolocation) return undefined;

    const ids = key.split(",");
    let stopped = false;
    let lastSentAt = 0;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        if (stopped || now - lastSentAt < 10000) return;
        lastSentAt = now;

        ids.forEach((id) => {
          driverApi
            .patch(`/drivers/auth/bookings/${id}/driver-location`, {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              accuracy: position.coords.accuracy
            })
            .catch(() => {
              /* a dropped update must not disturb the dashboard */
            });
        });
      },
      () => {
        /* location permission was declined or the sensor is unavailable */
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );

    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [key, active]);
}

/**
 * While a driver is online, keeps their position fresh on the server (every ~15 s).
 * The nearest online driver gets each new ride request, so a stale position means no requests.
 */
function useDriverPresenceReporter(online, onError) {
  useEffect(() => {
    if (!online) return undefined;
    if (typeof navigator === "undefined" || !navigator.geolocation) return undefined;

    let stopped = false;
    let lastSentAt = 0;
    let latest = null;

    const send = () => {
      if (stopped || !latest) return;
      lastSentAt = Date.now();
      driverApi.patch("/drivers/auth/presence/location", latest).catch(() => {});
    };

    // A phone that is standing still reports no new GPS fixes, so the last one is re-sent every 30 s.
    // Without this the server thinks the driver went away and takes them offline after a few minutes.
    const heartbeat = setInterval(send, 30000);

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        latest = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy };
        if (Date.now() - lastSentAt >= 15000) send();
      },
      () => onError?.("Location is unavailable, so you may stop receiving ride requests. Check your browser's location permission."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
    );

    return () => {
      stopped = true;
      clearInterval(heartbeat);
      navigator.geolocation.clearWatch(watchId);
    };
  }, [online]);
}

const ACTIVE_RIDE_STATUSES = ["pending", "driver_assigned", "driver_reached", "ride_started"];

function BookingWidget() {
  return (
    <div className="booking-form booking-cta">
      <h3>Plan your ride</h3>
      <p>Search your pickup and drop, confirm the pickup on the map, and we find the nearest captain for you.</p>
      <Link className="primary-button full-width" to="/ride">
        Book a ride
      </Link>
    </div>
  );
}

function CardGrid({ items, emptyText }) {
  if (!items?.length) {
    return <div className="empty-state">{emptyText}</div>;
  }

  return (
    <div className="card-grid">
      {items.map((item) => (
        <article className="info-card" key={item._id || item.name}>
          <div className="card-media">
            <ListingImage sources={[item.imageUrl, ...(item.gallery || [])]} alt={item.name} label={item.name} />
          </div>
          <div className="info-card-top">
            <span className="tag">{item.type}</span>
            <strong>{item.rating ? `* ${item.rating}` : ""}</strong>
          </div>
          <h3>{item.name}</h3>
          <p>{item.description}</p>
          <div className="info-card-meta">
            <span>{item.location}</span>
            <strong>{item.price ? `Rs ${item.price}` : "Free"}</strong>
          </div>
        </article>
      ))}
    </div>
  );
}

function ListingCardGrid({
  items,
  emptyText,
  onToggleFavorite,
  favorites = [],
  canFavorite = false,
  detailBasePath = "",
  detailPathResolver = null
}) {
  if (!items?.length) {
    return <div className="empty-state">{emptyText}</div>;
  }

  return (
    <div className="card-grid">
      {items.map((item) => {
        const isSaved = favorites.includes(item._id);
        return (
          <article className="info-card" key={item._id || item.name}>
            <div className="card-media">
              <ListingImage sources={[item.imageUrl, ...(item.gallery || [])]} alt={item.name} label={item.name} />
            </div>
            <div className="info-card-top">
              <span className="tag">{item.type}</span>
              <strong>{item.rating ? `* ${item.rating}` : ""}</strong>
            </div>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <div className="info-card-meta">
              <span>{item.location}</span>
              <strong>{item.price ? `Rs ${item.price}` : "Free"}</strong>
            </div>
            {item.slug && (detailPathResolver || detailBasePath) ? (
              <Link className="ghost-button full-width" to={detailPathResolver ? detailPathResolver(item) : `${detailBasePath}/${item.slug}`}>
                View Details
              </Link>
            ) : null}
            {canFavorite ? (
              <button className="ghost-button full-width" type="button" onClick={() => onToggleFavorite?.(item._id)}>
                {isSaved ? "Remove Saved" : "Save"}
              </button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

function ListingFilters({
  search,
  setSearch,
  category,
  setCategory,
  availability,
  setAvailability,
  minRating,
  setMinRating,
  categories = []
}) {
  return (
    <div className="listing-filters">
      <input
        className="filter-input"
        placeholder="Search by name, area or description"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <select className="filter-input" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">All categories</option>
        {categories.map((item) => (
          <option value={item} key={item}>
            {item}
          </option>
        ))}
      </select>
      <select className="filter-input" value={availability} onChange={(e) => setAvailability(e.target.value)}>
        <option value="">Any availability</option>
        <option value="available">Available</option>
        <option value="limited">Limited</option>
        <option value="busy">Busy</option>
        <option value="closed">Closed</option>
      </select>
      <select className="filter-input" value={minRating} onChange={(e) => setMinRating(e.target.value)}>
        <option value="">Any rating</option>
        <option value="4">4+ stars</option>
        <option value="3">3+ stars</option>
        <option value="2">2+ stars</option>
      </select>
    </div>
  );
}

function StatusFlow({ currentStatus, bookingId }) {
  const steps = [
    { key: "pending", label: "Booking Created" },
    { key: "driver_assigned", label: "Driver Assigned" },
    { key: "driver_reached", label: "Driver Reached" },
    { key: "ride_started", label: "Ride Started" },
    { key: "ride_completed", label: "Ride Completed" },
    { key: "payment_settled", label: "Payment Settled" }
  ];

  const activeIndex = steps.findIndex((step) => step.key === currentStatus);

  return (
    <div className="status-flow">
      <div className="status-flow-head">
        <strong>{bookingId}</strong>
        <span>{currentStatus?.replaceAll("_", " ")}</span>
      </div>
      <div className="status-flow-steps">
        {steps.map((step, index) => (
          <div key={step.key} className={`flow-step ${index <= activeIndex ? "active" : ""}`}>
            <span>{index + 1}</span>
            <p>{step.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function buildMapsQuery(text) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
}

function HomePage() {
  const [data, setData] = useState({ featured: [], byType: {}, popularRoutes: [], categories: [] });

  useSeo(
    "Chalo Omkareshwar | Ride Booking, Hotels, Temples and Travel Guide",
    "Book rides, discover hotels, dharamshalas, temples and restaurants across Omkareshwar with a mobile-friendly travel platform.",
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Chalo Omkareshwar",
      url: typeof window !== "undefined" ? window.location.origin : undefined
    }
  );

  useEffect(() => {
    api.get("/listings/home").then((response) => setData(response.data));
  }, []);
  useReveal(data);

  // The banner video only plays while it is on screen (the file is large).
  useEffect(() => {
    const video = document.querySelector(".video-band-media");
    if (!video || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <WebsiteShell>
      <main className="page home-page">
        <Hero featured={data.featured} />
        <PlacesMarquee />

        <section className="section home-section" id="explore">
          <BigHeading title="Explore" subtitle="everything Omkareshwar in one place" />
          <PhotoSlider items={data.categories?.length ? data.categories : DEFAULT_CATEGORIES} />
        </section>

        <section className="video-band">
          <video className="video-band-media" src="/videos/hero-river.mp4" muted loop playsInline preload="none" aria-hidden="true" />
          <div className="video-band-shade" />
          <div className="video-band-copy" data-reveal>
            <span>Narmada &bull; Omkareshwar</span>
            <h2>Where the river meets devotion</h2>
            <p>Walk the sacred Parikrama with live GPS, an audio guide at every stop and a certificate at the end.</p>
            <div className="band-cta">
              <Link className="pill-cta" to="/parikrama">
                Start Parikrama
              </Link>
              <Link className="pill-cta alt" to="/around-me">
                Around Me
              </Link>
            </div>
          </div>
        </section>

        <section className="band band-routes">
          <div className="band-inner">
            <BigHeading title="Popular Routes" subtitle="most used connections" tone="navy" />
            <RouteTickets items={data.popularRoutes} />
            <div className="band-cta" data-reveal>
              <Link className="pill-cta" to="/ride">
                Book a ride
              </Link>
            </div>
          </div>
        </section>

        <section className="section home-section">
          <BigHeading title="Stays & Services" subtitle="trusted options for every visitor" />
          <StaysShowcase items={data.featured} />
          <div className="band-cta" data-reveal>
            <Link className="pill-cta" to="/hotels">
              Discover more
            </Link>
          </div>
        </section>

        <section className="band band-dark">
          <div className="band-inner">
            <BigHeading title="Why Chalo" subtitle="built for pilgrims and local travel" tone="white" />
            <div className="why-grid">
              {[
                { n: "01", title: "Reliable booking", text: "Book rides with clear price estimation and secure login." },
                { n: "02", title: "Local discovery", text: "Find hotels, dharamshalas, restaurants and temples in one flow." },
                { n: "03", title: "Live ride tracking", text: "See your driver on the map and get email updates at every step of the ride." }
              ].map((item, index) => (
                <article className="why-card" key={item.n} data-reveal style={{ "--d": `${index * 90}ms` }}>
                  <span>{item.n}</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section home-section cta-final" data-reveal>
          <h2>Ready for your Omkareshwar journey?</h2>
          <div className="band-cta">
            <Link className="pill-cta" to="/ride">
              Book a ride
            </Link>
            <Link className="pill-cta alt" to="/driver-apply">
              Become a driver
            </Link>
            <Link className="pill-cta alt" to="/list-your-business">
              List your business
            </Link>
          </div>
        </section>

      </main>
    </WebsiteShell>
  );
}

function HotelPage() {
  return (
    <ListingDirectoryPage
      type="hotel"
      title="Hotels in Omkareshwar"
      eyebrow="Hotel Management"
      subtitle="Budget, premium, family and pilgrim hotel listings with direct contact and directions."
      detailBasePath="/hotels"
    />
  );
}

function HotelDetailRoute() {
  return <ListingDetailPage typeLabel="Hotel" />;
}

function DharamshalaPage() {
  return (
    <ListingDirectoryPage
      type="dharamshala"
      title="Dharamshalas in Omkareshwar"
      eyebrow="Dharamshala Management"
      subtitle="Verified pilgrim stays with easy call, WhatsApp and directions."
      detailBasePath="/dharamshalas"
    />
  );
}

function DharamshalaDetailRoute() {
  return <ListingDetailPage typeLabel="Dharamshala" />;
}

function RestaurantPage() {
  return (
    <ListingDirectoryPage
      type="restaurant"
      title="Restaurants and Dhabas"
      eyebrow="Food Options"
      subtitle="Family restaurants, local food, traditional meals and dhabas around Omkareshwar."
      detailBasePath="/restaurants"
    />
  );
}

function RestaurantDetailRoute() {
  return <ListingDetailPage typeLabel="Restaurant" />;
}

function TemplePage() {
  return (
    <ListingDirectoryPage
      type="temple"
      title="Temples and Religious Attractions"
      eyebrow="Temple Directory"
      subtitle="Temple timings, history, aarti timing and nearby services in one place."
      detailBasePath="/temples"
    />
  );
}

function TempleDetailRoute() {
  return <ListingDetailPage typeLabel="Temple" />;
}

function AroundMePage() {
  useSeo(
    "Around Me | Places to Visit, Stay and Eat Near You",
    "Find temples, hotels and restaurants near your current location in Omkareshwar, or search any other place."
  );
  return (
    <WebsiteShell>
      <main className="page dashboard">
        <NearbyExplorer />
      </main>
    </WebsiteShell>
  );
}

function ParikramaPage() {
  const { user } = useAuth();
  const [tracking, setTracking] = useState(false);
  const [permissionState, setPermissionState] = useState("idle");
  const [currentPosition, setCurrentPosition] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [status, setStatus] = useState("Press start to request location access.");
  const [visitedIds, setVisitedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("parikrama.visited") || "[]");
    } catch {
      return [];
    }
  });
  const [stamps, setStamps] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("parikrama.stamps") || "[]");
    } catch {
      return [];
    }
  });
  const [startedAt, setStartedAt] = useState(() => localStorage.getItem("parikrama.startedAt") || "");
  const [completedAt, setCompletedAt] = useState(() => localStorage.getItem("parikrama.completedAt") || "");
  const [activeStopId, setActiveStopId] = useState(parikramaStops[0]?.id || "");
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [autoPlay, setAutoPlay] = useState(true);
  const [showCertificate, setShowCertificate] = useState(false);
  const watchIdRef = useRef(null);
  const lastSpokenRef = useRef("");

  useSeo(
    "Omkareshwar Parikrama | Live GPS, Audio Guide and Certificate",
    "Start Omkareshwar Parikrama with live GPS tracking, route progress, temple audio guide, stamps and a completion certificate.",
    {
      "@context": "https://schema.org",
      "@type": "TouristAttraction",
      name: "Omkareshwar Parikrama",
      touristType: "Pilgrimage route"
    }
  );

  useEffect(() => {
    localStorage.setItem("parikrama.visited", JSON.stringify(visitedIds));
  }, [visitedIds]);

  useEffect(() => {
    localStorage.setItem("parikrama.stamps", JSON.stringify(stamps));
  }, [stamps]);

  useEffect(() => {
    if (startedAt) localStorage.setItem("parikrama.startedAt", startedAt);
  }, [startedAt]);

  useEffect(() => {
    if (completedAt) localStorage.setItem("parikrama.completedAt", completedAt);
  }, [completedAt]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const currentTargetIndex = parikramaStops.findIndex((stop) => !visitedIds.includes(stop.id));
  const currentTarget = currentTargetIndex >= 0 ? parikramaStops[currentTargetIndex] : parikramaStops[parikramaStops.length - 1];
  const progressValue = Math.round((visitedIds.length / parikramaStops.length) * 100);
  const journeyComplete = visitedIds.length >= parikramaStops.length;
  const completedLabel = completedAt ? new Date(completedAt).toLocaleString() : "";

  const routeBounds = (() => {
    const lats = parikramaStops.map((stop) => stop.lat);
    const lngs = parikramaStops.map((stop) => stop.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    return {
      minLat,
      maxLat,
      minLng,
      maxLng,
      latSpan: Math.max(maxLat - minLat, 0.0001),
      lngSpan: Math.max(maxLng - minLng, 0.0001)
    };
  })();

  const projectPoint = (point) => {
    const width = 1000;
    const height = 700;
    const padding = 54;
    const x = padding + ((point.lng - routeBounds.minLng) / routeBounds.lngSpan) * (width - padding * 2);
    const y = padding + ((routeBounds.maxLat - point.lat) / routeBounds.latSpan) * (height - padding * 2);
    return {
      x: Math.max(padding, Math.min(width - padding, x)),
      y: Math.max(padding, Math.min(height - padding, y))
    };
  };

  const currentProjected = currentPosition ? projectPoint(currentPosition) : null;
  const routePolyline = parikramaStops.map((stop) => projectPoint(stop)).map((point) => `${point.x},${point.y}`).join(" ");

  const announceStop = (stop) => {
    if (!stop) return;
    if (!audioEnabled) {
      setStatus(`You have reached ${stop.name}. Audio is disabled.`);
      return;
    }

    const didSpeak = speakGuide(`${stop.name}. ${stop.guide}`);
    setStatus(didSpeak ? `Audio guide started for ${stop.name}.` : `Reached ${stop.name}.`);
    lastSpokenRef.current = stop.id;
  };

  const markStopVisited = (stop, source = "GPS") => {
    const alreadyVisited = visitedIds.includes(stop.id);
    const nextVisitedCount = alreadyVisited ? visitedIds.length : visitedIds.length + 1;

    setVisitedIds((current) => (current.includes(stop.id) ? current : [...current, stop.id]));
    setStamps((current) => (current.includes(stop.id) ? current : [...current, stop.id]));
    if (!startedAt) setStartedAt(new Date().toISOString());
    setStatus(`${source}: You have reached ${stop.name}. Stamp collected.`);
    setActiveStopId(stop.id);
    announceStop(stop);
    if (nextVisitedCount >= parikramaStops.length && !completedAt) {
      const now = new Date().toISOString();
      setCompletedAt(now);
      setShowCertificate(true);
    }
  };

  useEffect(() => {
    if (!tracking || !currentPosition) return;

    let nearestStop = null;
    let nearestDistance = Infinity;

    for (const stop of parikramaStops) {
      const distance = haversineDistanceMeters(currentPosition, stop);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestStop = stop;
      }
    }

    if (currentTarget) {
      const targetDistance = haversineDistanceMeters(currentPosition, currentTarget);
      setActiveStopId(currentTarget.id);

      if (targetDistance <= 50 && !visitedIds.includes(currentTarget.id)) {
        markStopVisited(currentTarget);
        return;
      }

      if (autoPlay && targetDistance <= 30 && lastSpokenRef.current !== currentTarget.id) {
        announceStop(currentTarget);
      } else if (tracking) {
        const nearestLabel = nearestStop ? `Nearest stop: ${nearestStop.name} (${formatMeters(nearestDistance)} away).` : "";
        setStatus(
          `Tracking live position. Current target: ${currentTarget.name} (${formatMeters(targetDistance)} away). ${nearestLabel}`.trim()
        );
      }
    }
  }, [tracking, currentPosition, autoPlay, visitedIds, currentTarget]);

  useEffect(() => {
    if (journeyComplete && !completedAt) {
      setCompletedAt(new Date().toISOString());
      setShowCertificate(true);
    }
  }, [journeyComplete, completedAt]);

  const startTracking = async () => {
    if (!navigator.geolocation) {
      setPermissionState("unsupported");
      setStatus("Geolocation is not supported on this device.");
      return;
    }

    setPermissionState("requesting");
    setStatus("Waiting for location permission...");

    const beginWatch = () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          setTracking(true);
          setPermissionState("granted");
          setCurrentPosition({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
          setAccuracy(position.coords.accuracy || null);
          setStatus("Live GPS active. Walking the parikrama route...");
        },
        (error) => {
          setPermissionState("denied");
          setStatus(error.message || "Unable to access your location.");
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000
        }
      );
    };

    beginWatch();
  };

  const stopTracking = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTracking(false);
    setStatus("Live tracking stopped.");
  };

  const resetJourney = () => {
    stopTracking();
    setVisitedIds([]);
    setStamps([]);
    setCurrentPosition(null);
    setAccuracy(null);
    setActiveStopId(parikramaStops[0]?.id || "");
    setStartedAt("");
    setCompletedAt("");
    setShowCertificate(false);
    lastSpokenRef.current = "";
    localStorage.removeItem("parikrama.visited");
    localStorage.removeItem("parikrama.stamps");
    localStorage.removeItem("parikrama.startedAt");
    localStorage.removeItem("parikrama.completedAt");
    setStatus("Journey reset. Press start to begin again.");
  };

  const downloadCertificate = () => {
    const completedTime = completedAt || new Date().toISOString();
    const blob = buildParikramaCertificatePdf({
      name: user?.name || "Guest Traveler",
      visitedCount: visitedIds.length,
      totalCount: parikramaStops.length,
      completedAt: new Date(completedTime).toLocaleString()
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "omkareshwar-parikrama-certificate.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section parikrama-hero">
          <div className="parikrama-hero-copy">
            <span className="pill">Live Parikrama</span>
            <h1>Omkareshwar Parikrama with GPS, audio and stamps</h1>
            <p>
              Start the route, allow location access, and walk through Omkareshwar with live temple detection,
              guide audio, and a completion certificate.
            </p>
            <div className="hero-actions">
              {!tracking ? (
                <button className="primary-button" type="button" onClick={startTracking}>
                  Start Omkareshwar Parikrama
                </button>
              ) : (
                <button className="primary-button" type="button" onClick={stopTracking}>
                  Stop Tracking
                </button>
              )}
              <button className="ghost-button" type="button" onClick={resetJourney}>
                Reset Journey
              </button>
              <Link className="ghost-button" to="/temples">
                Temple Directory
              </Link>
            </div>
            <div className="parikrama-meta">
              <article>
                <strong>{progressValue}%</strong>
                <span>Completed</span>
              </article>
              <article>
                <strong>{visitedIds.length}</strong>
                <span>Visited stops</span>
              </article>
              <article>
                <strong>{currentPosition ? formatMeters(accuracy) : "Waiting"}</strong>
                <span>GPS accuracy</span>
              </article>
            </div>
          </div>
          <div className="parikrama-status-card glass-card">
            <span className="scene-label">Live status</span>
            <h3>{tracking ? "Tracking enabled" : "Not started yet"}</h3>
            <p>{status}</p>
            <div className="parikrama-switches">
              <button className={`toggle-chip ${audioEnabled ? "active" : ""}`} type="button" onClick={() => setAudioEnabled((current) => !current)}>
                Audio {audioEnabled ? "On" : "Off"}
              </button>
              <button className={`toggle-chip ${autoPlay ? "active" : ""}`} type="button" onClick={() => setAutoPlay((current) => !current)}>
                Auto Guide {autoPlay ? "On" : "Off"}
              </button>
            </div>
            <div className="route-progress">
              <div className="route-progress-bar">
                <span style={{ width: `${progressValue}%` }} />
              </div>
              <small>
                {visitedIds.length} of {parikramaStops.length} stops visited
              </small>
            </div>
            {journeyComplete ? (
              <div className="certificate-callout">
                <strong>Route completed</strong>
                <p>Download your certificate and share it on WhatsApp after the final stop.</p>
                <button className="primary-button" type="button" onClick={downloadCertificate}>
                  Download Certificate
                </button>
              </div>
            ) : null}
          </div>
        </section>

        <section className="section">
          <SectionHeading
            eyebrow="Live Map"
            title="Track your blue dot on the parikrama route"
            subtitle="Coordinates are approximate and can be refined later from the admin side."
          />
          <div className="parikrama-map-shell">
            <svg className="parikrama-map" viewBox="0 0 1000 700" role="img" aria-label="Omkareshwar parikrama map">
              <defs>
                <linearGradient id="routeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>
              <rect width="1000" height="700" rx="34" fill="#0f172a" />
              <polyline points={routePolyline} fill="none" stroke="url(#routeGradient)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="20 18" opacity="0.9" />
              {parikramaStops.map((stop, index) => {
                const point = projectPoint(stop);
                const visited = visitedIds.includes(stop.id);
                const unlocked = index === 0 || visitedIds.includes(parikramaStops[index - 1]?.id);
                return (
                  <g key={stop.id}>
                    <circle cx={point.x} cy={point.y} r="26" fill={visited ? "#16a34a" : unlocked ? "#f97316" : "#475569"} opacity="0.28" />
                    <circle cx={point.x} cy={point.y} r="11" fill={visited ? "#16a34a" : unlocked ? "#f97316" : "#94a3b8"} />
                    <text x={point.x + 18} y={point.y - 18} fill="#e2e8f0" fontSize="22" fontWeight="700">
                      {stop.name}
                    </text>
                    <text x={point.x + 18} y={point.y + 8} fill="#94a3b8" fontSize="14">
                      {stop.category}
                    </text>
                  </g>
                );
              })}
              {currentProjected ? (
                <g>
                  <circle cx={currentProjected.x} cy={currentProjected.y} r="16" fill="#3b82f6" opacity="0.25">
                    <animate attributeName="r" values="16;22;16" dur="2s" repeatCount="indefinite" />
                  </circle>
                  <circle cx={currentProjected.x} cy={currentProjected.y} r="8" fill="#3b82f6" />
                </g>
              ) : null}
            </svg>
            <div className="parikrama-map-legend">
              <span><i className="legend-dot blue" /> Blue dot = your location</span>
              <span><i className="legend-dot green" /> Visited stop</span>
              <span><i className="legend-dot orange" /> Next unlocked stop</span>
            </div>
          </div>
        </section>

        <section className="section">
          <SectionHeading
            eyebrow="Route Stops"
            title="Visit stops one by one and collect stamps"
            subtitle="The next temple unlocks after you visit the current one."
          />
          <div className="parikrama-grid">
            {parikramaStops.map((stop, index) => {
              const visited = visitedIds.includes(stop.id);
              const unlocked = index === 0 || visitedIds.includes(parikramaStops[index - 1]?.id);
              const distance = currentPosition ? haversineDistanceMeters(currentPosition, stop) : null;
              const isActive = activeStopId === stop.id;
              return (
                <article className={`parikrama-card ${visited ? "visited" : ""} ${isActive ? "active" : ""}`} key={stop.id}>
                  <div className="parikrama-card-head">
                    <span className="pill">{stop.category}</span>
                    <span className={`stamp-chip ${visited ? "collected" : unlocked ? "open" : "locked"}`}>
                      {visited ? "Stamp collected" : unlocked ? "Unlocked" : "Locked"}
                    </span>
                  </div>
                  <h3>{stop.name}</h3>
                  <p>{stop.description}</p>
                  <div className="parikrama-card-meta">
                    <span>{formatMeters(distance)}</span>
                    <span>{unlocked ? "Ready to visit" : "Visit previous stop first"}</span>
                  </div>
                  <div className="hero-actions parikrama-card-actions">
                    <button className="ghost-button" type="button" onClick={() => announceStop(stop)}>
                      Listen Guide
                    </button>
                    <a className="ghost-button" href={stop.mapsUrl} target="_blank" rel="noreferrer">
                      Open Map
                    </a>
                    <button
                      className="primary-button"
                      type="button"
                      disabled={distance === null || distance > 50}
                      onClick={() => markStopVisited(stop, "Manual")}
                    >
                      Collect Stamp
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="section">
          <SectionHeading
            eyebrow="Pilgrim Essentials"
            title="Helpful services to show on the route"
            subtitle="These points can be expanded later through admin management."
          />
          <div className="pill-grid parikrama-service-grid">
            {parikramaServices.map((service) => (
              <div className="pill-card" key={service}>
                {service}
              </div>
            ))}
          </div>
        </section>

        {showCertificate ? (
          <section className="section">
            <div className="certificate-card glass-card">
              <div>
                <span className="pill">Certificate</span>
                <h3>Congratulations, you completed Omkareshwar Parikrama.</h3>
                <p>
                  Completed on {completedLabel || "just now"} with {visitedIds.length} route stops visited.
                </p>
              </div>
              <div className="hero-actions">
                <button className="primary-button" type="button" onClick={downloadCertificate}>
                  Download PDF
                </button>
                <button className="ghost-button" type="button" onClick={() => setShowCertificate((current) => !current)}>
                  {showCertificate ? "Hide Certificate" : "Show Certificate"}
                </button>
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </WebsiteShell>
  );
}

function AuthPage({ mode }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isLogin = mode === "login";
  const place = useLocation();
  // Where the rider was heading before being asked to log in (only same-site paths are honoured).
  const back = typeof place.state?.from === "string" && place.state.from.startsWith("/") && !place.state.from.startsWith("//") ? place.state.from : "/";
  const [endedNotice] = useState(() => {
    try {
      return sessionStorage.getItem("chalo-session-ended") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    // Shown once: clear the flag after the notice has been rendered (not inside the initializer, which React may run twice).
    try {
      sessionStorage.removeItem("chalo-session-ended");
    } catch {
      /* ignore */
    }
  }, []);

  if (auth.user) {
    return <Navigate to={back} replace />;
  }

  const onSubmit = async (event) => {
    event.preventDefault();
    try {
      setLoading(true);
      setError("");
      if (isLogin) {
        await auth.login({ email: form.email, password: form.password });
      } else {
        await auth.register(form);
      }
      navigate(back, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <WebsiteShell>
      <main className="auth-wrap">
        <form className="auth-card" onSubmit={onSubmit}>
          <span className="pill">{isLogin ? "Welcome back" : "Create account"}</span>
          <h1>{isLogin ? "Login to continue" : "Register to get started"}</h1>
          {endedNotice ? <p className="status-line error">Your session ended. Please log in again to continue.</p> : null}
          <p>{isLogin ? "Access your rides, bookings and account." : "Create your traveler profile in one step."}</p>
          {!isLogin ? (
            <input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          ) : null}
          <input placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          {!isLogin ? (
            <input placeholder="Phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          ) : null}
          <input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <button className="primary-button full-width" type="submit" disabled={loading}>
            {loading ? "Please wait..." : isLogin ? "Login" : "Register"}
          </button>
          {error ? <p className="status-line error">{error}</p> : null}
          {!isLogin ? (
            <p className="helper-text">
              By registering you agree to our <Link to="/terms">Terms &amp; Conditions</Link> and{" "}
              <Link to="/privacy">Privacy Policy</Link>.
            </p>
          ) : null}
          <p className="helper-text">
            {isLogin ? (
              <Link to="/register">Need an account? Register here</Link>
            ) : (
              <Link to="/login">Already have an account? Login here</Link>
            )}
          </p>
        </form>
      </main>
    </WebsiteShell>
  );
}

function DashboardPage() {
  const auth = useAuth();
  const [bookings, setBookings] = useState([]);
  const [tableBookings, setTableBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [form, setForm] = useState({
    pickup: "",
    destination: "",
    vehicleType: "cab",
    travelDate: "",
    notes: "",
    paymentMethod: "cash"
  });
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState("success");
  const [submitting, setSubmitting] = useState(false);
  const [shareLocation, setShareLocation] = useState(true);
  const [estimate, setEstimate] = useState(null);
  const { options: paymentOptions } = usePaymentOptions();
  const [qrPanel, setQrPanel] = useState(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (!form.pickup || !form.destination) {
        setEstimate(null);
        return;
      }

      api
        .post("/bookings/estimate", {
          pickup: form.pickup,
          destination: form.destination,
          vehicleType: form.vehicleType
        })
        .then((response) => setEstimate(response.data.estimate))
        .catch(() => setEstimate(null));
    }, 400);

    return () => clearTimeout(handler);
  }, [form.pickup, form.destination, form.vehicleType]);

  // Everything the overview needs, loaded together. Each request is tolerated
  // individually so one failing endpoint cannot blank the whole dashboard.
  useEffect(() => {
    if (!auth.user) return;

    const load = (path, pick, setter) =>
      api
        .get(path)
        .then((response) => setter(pick(response.data)))
        .catch(() => setter([]));

    load("/bookings/mine", (d) => d.bookings || [], setBookings);
    load("/table-bookings/mine", (d) => d.bookings || [], setTableBookings);
    load("/payments/mine", (d) => d.payments || [], setPayments);
    load("/notifications/mine", (d) => d.notifications || [], setNotifications);
    api
      .get("/profile")
      .then((response) => setFavorites(response.data.user?.favorites || []))
      .catch(() => setFavorites([]));
  }, [auth.user]);

  // While a ride is live the rider keeps the driver's map pin up to date.
  const activeBooking = bookings.find((item) => ACTIVE_RIDE_STATUSES.includes(item.status));
  useLiveLocationReporter(activeBooking?.bookingId, Boolean(activeBooking?.shareLocation));

  if (!auth.user) {
    return <Navigate to="/login" replace />;
  }

  const refreshBookings = async () => {
    const refreshed = await api.get("/bookings/mine");
    setBookings(refreshed.data.bookings || []);
  };

  const submitRide = async (event) => {
    event.preventDefault();
    try {
      setSubmitting(true);
      setMessage("");

      const pickupLocation = shareLocation ? await requestCurrentPosition() : null;
      const { data } = await api.post("/bookings", { ...form, pickupLocation, shareLocation: Boolean(pickupLocation) });
      const booking = data.booking;
      setBookings((current) => [booking, ...current]);

      setQrPanel(data.payment?.qr ? { qr: data.payment.qr, amount: data.payment.amount, bookingId: booking.bookingId } : null);

      setMessageTone("success");
      setMessage(
        `Booking ${booking.bookingId} confirmed. Total Rs ${booking.totalAmount}. ${data.payment?.note || ""}`.trim()
      );
      setForm({ pickup: "", destination: "", vehicleType: "cab", travelDate: "", notes: "", paymentMethod: "cash" });
    } catch (error) {
      setMessageTone("error");
      setMessage(error.response?.data?.message || "Booking could not be saved.");
    } finally {
      setSubmitting(false);
    }
  };

  const completedRides = bookings.filter((item) => ["ride_completed", "payment_settled"].includes(item.status));
  const upcomingTables = tableBookings.filter((item) => ["pending", "confirmed"].includes(item.status));
  const unreadNotifications = notifications.filter((item) => !item.read);
  const totalSpend = payments
    .filter((item) => item.status === "paid")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const duePayments = bookings
    .filter((item) => item.paymentStatus === "pending" && item.status !== "cancelled")
    .reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);

  const stats = [
    { key: "rides", label: "Total rides", value: bookings.length, hint: `${completedRides.length} completed` },
    { key: "tables", label: "Table bookings", value: tableBookings.length, hint: `${upcomingTables.length} upcoming` },
    { key: "spend", label: "Paid so far", value: `Rs ${totalSpend}`, hint: `Rs ${duePayments} still due` },
    { key: "saved", label: "Saved places", value: favorites.length, hint: "Across all categories" },
    {
      key: "alerts",
      label: "Notifications",
      value: notifications.length,
      hint: unreadNotifications.length ? `${unreadNotifications.length} unread` : "All caught up"
    }
  ];

  return (
    <WebsiteShell>
      <main className="page dashboard">
        <section className="dashboard-hero">
          <div className="dashboard-hero-copy">
            <span className="pill">My Account</span>
            <h1>Welcome back, {auth.user.name}</h1>
            <p>Book a ride, track it live, and keep an eye on every reservation from one place.</p>
            <div className="dashboard-quick-links">
              <Link className="ghost-button" to="/my-bookings">
                My bookings
              </Link>
              <Link className="ghost-button" to="/payments">
                Payments
              </Link>
              <Link className="ghost-button" to="/notifications">
                Notifications
              </Link>
              <Link className="ghost-button" to="/profile">
                Profile
              </Link>
            </div>
            <dl className="account-strip">
              <div>
                <dt>Email</dt>
                <dd>{auth.user.email}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{auth.user.phone || "Not added yet"}</dd>
              </div>
              <div>
                <dt>Account</dt>
                <dd className="capitalize">{auth.user.role}</dd>
              </div>
            </dl>
          </div>
          <aside className={`ride-status-card ${activeBooking ? "live" : "idle"}`}>
            <span className="ride-status-label">{activeBooking ? "Ride in progress" : "No active ride"}</span>
            {activeBooking ? (
              <>
                <strong className="ride-status-figure">{activeBooking.status.replace(/_/g, " ")}</strong>
                <p className="ride-status-route">
                  {activeBooking.pickup} &rarr; {activeBooking.destination}
                </p>
                <dl className="ride-status-facts">
                  <div>
                    <dt>Booking</dt>
                    <dd>{activeBooking.bookingId}</dd>
                  </div>
                  <div>
                    <dt>Driver</dt>
                    <dd>{activeBooking.driverName || activeBooking.driver?.name || "Assigning"}</dd>
                  </div>
                  <div>
                    <dt>Fare</dt>
                    <dd>Rs {activeBooking.totalAmount}</dd>
                  </div>
                  <div>
                    <dt>ETA</dt>
                    <dd>{activeBooking.estimatedTimeMinutes} min</dd>
                  </div>
                </dl>
                <Link className="primary-button full-width" to="/my-bookings">
                  Track this ride
                </Link>
              </>
            ) : (
              <>
                <strong className="ride-status-figure">{bookings.length}</strong>
                <p className="ride-status-route">rides booked with Chalo Omkareshwar so far.</p>
                <p className="helper-text">Fill the form below to book your next one.</p>
              </>
            )}
          </aside>
        </section>

        <section className="stat-tiles" aria-label="Account overview">
          {stats.map((stat) => (
            <article className="stat-tile" key={stat.key}>
              <span className="stat-tile-label">{stat.label}</span>
              <strong className="stat-tile-value">{stat.value}</strong>
              <span className="stat-tile-hint">{stat.hint}</span>
            </article>
          ))}
        </section>

        <section className="section compact">
          <SectionHeading eyebrow="New Booking" title="Book a ride" subtitle="Search places, confirm your pickup on the map and meet your captain." />
          {activeBooking ? (
            <p className="helper-text">You have a ride in progress.</p>
          ) : null}
          <Link className="primary-button" to="/ride">
            {activeBooking ? "Open my ride" : "Book a ride"}
          </Link>
        </section>

        <section className="section compact">
          <SectionHeading
            eyebrow="Overview"
            title="Everything at a glance"
            subtitle="Your latest rides, table reservations, payments and alerts."
          />
          <div className="overview-grid">
            <article className="overview-panel">
              <header className="overview-panel-head">
                <h3>Recent rides</h3>
                <Link to="/my-bookings">View all</Link>
              </header>
              {bookings.length ? (
                <ul className="overview-list">
                  {bookings.slice(0, 4).map((item) => (
                    <li key={item._id}>
                      <div>
                        <strong>
                          {item.pickup} &rarr; {item.destination}
                        </strong>
                        <span>
                          {item.bookingId} &middot; {item.vehicleType}
                          {item.bookingDate ? ` · ${item.bookingDate}` : ""}
                        </span>
                      </div>
                      <div className="overview-list-meta">
                        <strong>Rs {item.totalAmount}</strong>
                        <span className={`badge status-${item.status}`}>{item.status.replace(/_/g, " ")}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">No rides booked yet.</div>
              )}
            </article>

            <article className="overview-panel">
              <header className="overview-panel-head">
                <h3>Table bookings</h3>
                <Link to="/restaurants">Book a table</Link>
              </header>
              {tableBookings.length ? (
                <ul className="overview-list">
                  {tableBookings.slice(0, 4).map((item) => (
                    <li key={item._id}>
                      <div>
                        <strong>{item.restaurantName}</strong>
                        <span>
                          {item.guests} guest(s) &middot; {item.bookingDate} at {item.bookingTime}
                        </span>
                      </div>
                      <div className="overview-list-meta">
                        {item.totalAmount ? <strong>Rs {item.totalAmount}</strong> : null}
                        <span className={`badge status-${item.status}`}>{item.status}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">No table bookings yet.</div>
              )}
            </article>

            <article className="overview-panel">
              <header className="overview-panel-head">
                <h3>Payments</h3>
                <Link to="/payments">View all</Link>
              </header>
              {payments.length ? (
                <ul className="overview-list">
                  {payments.slice(0, 4).map((item) => (
                    <li key={item._id}>
                      <div>
                        <strong>{item.bookingId}</strong>
                        <span>{item.paymentMethod}</span>
                      </div>
                      <div className="overview-list-meta">
                        <strong>Rs {item.amount}</strong>
                        <span className={`badge status-${item.status}`}>{item.status}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">No payments yet.</div>
              )}
            </article>

            <article className="overview-panel">
              <header className="overview-panel-head">
                <h3>Latest alerts</h3>
                <Link to="/notifications">View all</Link>
              </header>
              {notifications.length ? (
                <ul className="overview-list">
                  {notifications.slice(0, 4).map((item) => (
                    <li key={item._id}>
                      <div>
                        <strong>{item.title}</strong>
                        <span>{item.message}</span>
                      </div>
                      {!item.read ? <span className="badge status-pending">new</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">No notifications yet.</div>
              )}
            </article>
          </div>
        </section>
      </main>
    </WebsiteShell>
  );
}

function CategoryPage() {
  const { user } = useAuth();
  const location = useLocation();
  const category = location.pathname.split("/").pop();
  const [items, setItems] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState("");
  const [minRating, setMinRating] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  useEffect(() => {
    api.get(`/listings?type=${category}`).then((response) => setItems(response.data.listings));
    if (user) {
      api.get("/profile").then((response) => {
        setFavorites((response.data.user.favorites || []).map((item) => item._id));
      });
    }
  }, [category]);

  const categoryOptions = [...new Set(items.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const filteredItems = items.filter((item) => {
    const haystack = [item.name, item.description, item.location, item.category].join(" ").toLowerCase();
    const matchesSearch = !search || haystack.includes(search.toLowerCase());
    const matchesAvailability = !availability || (item.availabilityStatus || "").toLowerCase() === availability;
    const matchesRating = !minRating || Number(item.rating || 0) >= Number(minRating);
    const matchesCategory = !selectedCategory || item.category === selectedCategory;
    return matchesSearch && matchesAvailability && matchesRating && matchesCategory;
  });

  const toggleFavorite = async (id) => {
    const { data } = await api.patch(`/profile/favorites/${id}`);
    setFavorites((data.user.favorites || []).map((item) => item._id));
  };

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading
            eyebrow="Category Listing"
            title={category}
            subtitle="Dynamic category page connected to MongoDB listings."
          />
          <ListingFilters
            search={search}
            setSearch={setSearch}
            category={selectedCategory}
            setCategory={setSelectedCategory}
            availability={availability}
            setAvailability={setAvailability}
            minRating={minRating}
            setMinRating={setMinRating}
            categories={categoryOptions}
          />
          <ListingCardGrid
            items={filteredItems}
            emptyText="No records found."
            canFavorite={!!user}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
          />
        </section>
      </main>
    </WebsiteShell>
  );
}

function ListingDirectoryPage({ type, title, eyebrow, subtitle, detailBasePath }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState("");
  const [minRating, setMinRating] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  useSeo(`${title} | Chalo Omkareshwar`, subtitle, {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description: subtitle
  });

  useEffect(() => {
    api.get(`/listings?type=${type}`).then((response) => setItems(response.data.listings));
    if (user) {
      api.get("/profile").then((response) => setFavorites((response.data.user.favorites || []).map((item) => item._id)));
    }
  }, [type, user]);

  const categoryOptions = [...new Set(items.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const filteredItems = items.filter((item) => {
    const haystack = [item.name, item.description, item.location, item.category].join(" ").toLowerCase();
    const matchesSearch = !search || haystack.includes(search.toLowerCase());
    const matchesAvailability = !availability || (item.availabilityStatus || "").toLowerCase() === availability;
    const matchesRating = !minRating || Number(item.rating || 0) >= Number(minRating);
    const matchesCategory = !selectedCategory || item.category === selectedCategory;
    return matchesSearch && matchesAvailability && matchesRating && matchesCategory;
  });

  const toggleFavorite = async (id) => {
    const { data } = await api.patch(`/profile/favorites/${id}`);
    setFavorites((data.user.favorites || []).map((item) => item._id));
  };

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading eyebrow={eyebrow} title={title} subtitle={subtitle} />
          <ListingFilters
            search={search}
            setSearch={setSearch}
            category={selectedCategory}
            setCategory={setSelectedCategory}
            availability={availability}
            setAvailability={setAvailability}
            minRating={minRating}
            setMinRating={setMinRating}
            categories={categoryOptions}
          />
          <ListingCardGrid
            items={filteredItems}
            emptyText={`No ${title.toLowerCase()} found.`}
            canFavorite={!!user}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            detailBasePath={detailBasePath}
          />
        </section>
      </main>
    </WebsiteShell>
  );
}

/**
 * Table reservation for a restaurant listing. Mirrors the ride flow: the guest
 * picks cash or online, and the same payment switch decides whether a real
 * checkout opens.
 */
function TableBookingCard({ listing, slug }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { options: paymentOptions } = usePaymentOptions();
  const [qrPanel, setQrPanel] = useState(null);
  const [form, setForm] = useState({
    guestName: "",
    guestPhone: "",
    bookingDate: "",
    bookingTime: "",
    guests: "2",
    notes: "",
    paymentMethod: "cash"
  });
  const [quote, setQuote] = useState(null);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState("success");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setForm((current) => ({
        ...current,
        guestName: current.guestName || user.name || "",
        guestPhone: current.guestPhone || user.phone || ""
      }));
    }
  }, [user]);

  useEffect(() => {
    api
      .get(`/table-bookings/${slug}/quote`, { params: { guests: Math.min(40, Math.max(1, Number(form.guests) || 1)) } })
      .then((response) => setQuote(response.data))
      .catch(() => setQuote(null));
  }, [slug, form.guests]);

  const submit = async (event) => {
    event.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }

    try {
      setSubmitting(true);
      setStatus("");
      const { data } = await api.post(`/table-bookings/${slug}`, { ...form, guests: Number(form.guests) || 1 });
      setQrPanel(data.payment?.qr ? { qr: data.payment.qr, amount: data.payment.amount, bookingId: data.booking.bookingId } : null);
      setStatusTone("success");
      setStatus(
        `Table request ${data.booking.bookingId} placed for ${data.booking.guests} guest(s) on ` +
          `${data.booking.bookingDate} at ${data.booking.bookingTime}. ${data.payment?.note || ""}`.trim()
      );
      setForm((current) => ({ ...current, bookingDate: "", bookingTime: "", notes: "" }));
    } catch (error) {
      setStatusTone("error");
      setStatus(error.response?.data?.message || "Unable to book this table.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="detail-card" id="book-table">
      <h3>Book a table</h3>
      <p>
        Reserve a table at {listing.name}
        {listing.openingTime && listing.closingTime ? ` (open ${listing.openingTime} - ${listing.closingTime})` : ""}.
      </p>
      <form className="dashboard-form" onSubmit={submit}>
        <input
          placeholder="Your name"
          value={form.guestName}
          onChange={(e) => setForm({ ...form, guestName: e.target.value })}
        />
        <input
          placeholder="WhatsApp number"
          value={form.guestPhone}
          onChange={(e) => setForm({ ...form, guestPhone: e.target.value })}
        />
        <input
          type="date"
          value={form.bookingDate}
          onChange={(e) => setForm({ ...form, bookingDate: e.target.value })}
        />
        <input
          type="time"
          value={form.bookingTime}
          onChange={(e) => setForm({ ...form, bookingTime: e.target.value })}
        />
        <input
          type="number"
          min="1"
          max="40"
          aria-label="Number of guests"
          value={form.guests}
          onChange={(e) => setForm({ ...form, guests: e.target.value })}
          onBlur={() => setForm((current) => ({ ...current, guests: String(Math.min(40, Math.max(1, Number(current.guests) || 1))) }))}
        />
        <input
          placeholder="Any special request (optional)"
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
        <PaymentChoiceField
          value={form.paymentMethod}
          onChange={(value) => setForm({ ...form, paymentMethod: value })}
          options={paymentOptions.map((option) =>
            option.value === "cash"
              ? { ...option, label: "Pay at the restaurant", description: "Settle the bill in cash when you visit." }
              : option
          )}
          name="table-payment"
        />
        {quote?.totalAmount ? (
          <div className="estimate-box">
            <strong>Rs {quote.totalAmount}</strong>
            <span>estimated for {quote.guests} guest(s)</span>
          </div>
        ) : null}
        <button className="primary-button full-width" type="submit" disabled={submitting}>
          {submitting ? "Booking..." : "Book Table"}
        </button>
      </form>
      {status ? <p className={`status-line ${statusTone === "error" ? "error" : ""}`}>{status}</p> : null}
      {!user ? <p className="helper-text">Login to reserve a table.</p> : null}
      {qrPanel ? <QrPaymentPanel {...qrPanel} kind="table" /> : null}
    </article>
  );
}

function ListingDetailPage({ typeLabel }) {
  const { user } = useAuth();
  const { slug } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewForm, setReviewForm] = useState({ authorName: "", rating: 5, comment: "" });
  const [message, setMessage] = useState("");

  useEffect(() => {
    api.get(`/listings/${slug}`).then((response) => setData(response.data));
    api.get(`/reviews/${slug}`).then((response) => setReviews(response.data.reviews || []));
  }, [slug]);

  useSeo(data?.seo?.title || `Loading ${typeLabel}...`, data?.seo?.description || "", {
    "@context": "https://schema.org",
    "@type": "TouristAttraction",
    name: data?.listing?.name || typeLabel
  });

  const listing = data?.listing;
  const contactNumber = listing?.contactNumber || listing?.contact;
  const whatsappNumber = listing?.whatsappNumber || listing?.contactNumber || listing?.contact;

  if (!listing) {
    return (
      <WebsiteShell>
        <main className="auth-wrap">
          <div className="auth-card">
            <span className="pill">{typeLabel}</span>
            <h1>Loading details...</h1>
          </div>
        </main>
      </WebsiteShell>
    );
  }

  const openWhatsApp = () => {
    if (!whatsappNumber) return;
    window.open(
      `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi, I want information about ${listing.name}.`)}`,
      "_blank"
    );
  };

  const goDirections = () => {
    window.open(buildMapsQuery(listing.mapsLocation || listing.location || listing.name), "_blank");
  };

  const submitReview = async (event) => {
    event.preventDefault();
    try {
      if (!user) {
        setMessage("Login required to submit a review.");
        return;
      }
      await api.post(`/reviews/${slug}`, reviewForm);
      setMessage("Review submitted for approval.");
      setReviewForm({ authorName: user.name || "", rating: 5, comment: "" });
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to submit review.");
    }
  };

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <div className="detail-cover">
            <ListingImage
              sources={[listing.imageUrl, ...(listing.gallery || [])]}
              alt={listing.name}
              label={listing.name}
            />
          </div>
          <div className="detail-hero">
            <div>
              <span className="pill">{typeLabel}</span>
              <h1>{listing.name}</h1>
              <p>{listing.longDescription || listing.description}</p>
              <div className="hero-actions">
                {contactNumber ? (
                  <a className="primary-button" href={`tel:${contactNumber}`}>
                    Call Now
                  </a>
                ) : null}
                {whatsappNumber ? (
                  <button className="ghost-button" type="button" onClick={openWhatsApp}>
                    WhatsApp
                  </button>
                ) : null}
                <button className="ghost-button" type="button" onClick={goDirections}>
                  Get Directions
                </button>
                <button className="ghost-button" type="button" onClick={() => navigate("/ride")}>
                  Book Ride
                </button>
              </div>
            </div>
            <div className="detail-facts">
              <div>
                <strong>{listing.rating || 0}</strong>
                <span>Rating</span>
              </div>
              <div>
                <strong>{listing.priceRange || `Rs ${listing.price || 0}`}</strong>
                <span>Price</span>
              </div>
              <div>
                <strong>{listing.availabilityStatus || "available"}</strong>
                <span>Status</span>
              </div>
            </div>
          </div>

          <div className="detail-grid">
            <article className="detail-card">
              <h3>Overview</h3>
              <p>{listing.description}</p>
              {listing.category ? <p>Category: {listing.category}</p> : null}
              {listing.address ? <p>Address: {listing.address}</p> : null}
              {listing.distanceFromTemple ? <p>Distance from Temple: {listing.distanceFromTemple}</p> : null}
              {listing.timings ? <p>Timings: {listing.timings}</p> : null}
              {listing.aartiTimings ? <p>Aarti: {listing.aartiTimings}</p> : null}
            </article>
            <article className="detail-card">
              <h3>Facilities</h3>
              <ul className="detail-list">
                {[...new Set([...(listing.facilities || []), ...(listing.amenities || [])])].map((item) => (
                  <li key={item}>{item}</li>
                ))}
                {![...(listing.facilities || []), ...(listing.amenities || [])].length ? <li>No facilities listed yet.</li> : null}
              </ul>
            </article>
            <article className="detail-card">
              <h3>Gallery</h3>
              <div className="gallery-grid">
                {(listing.gallery?.length ? listing.gallery : [listing.imageUrl].filter(Boolean)).map((src, index) => (
                  <div className="gallery-item" key={`${src}-${index}`}>
                    <ListingImage sources={[src]} alt={`${listing.name} ${index + 1}`} label={listing.name} />
                  </div>
                ))}
                {!((listing.gallery?.length ? listing.gallery : [listing.imageUrl].filter(Boolean)).length) ? (
                  <div className="empty-state">No images uploaded yet.</div>
                ) : null}
              </div>
            </article>
            <article className="detail-card">
              <h3>Nearby Places</h3>
              <p>Attractions: {(listing.nearbyAttractions || []).join(", ") || "Not added yet."}</p>
              <p>Hotels: {(listing.nearbyHotels || []).join(", ") || "Not added yet."}</p>
              <p>Restaurants: {(listing.nearbyRestaurants || []).join(", ") || "Not added yet."}</p>
              <p>Temples: {(listing.nearbyTemples || []).join(", ") || "Not added yet."}</p>
            </article>
          </div>

          {listing.roomTypes?.length ? (
            <article className="detail-card">
              <h3>Room Types</h3>
              <div className="pill-grid">
                {listing.roomTypes.map((item) => (
                  <span className="pill-card" key={item}>
                    {item}
                  </span>
                ))}
              </div>
            </article>
          ) : null}

          {listing.menuHighlights?.length ? (
            <article className="detail-card">
              <h3>Menu Highlights</h3>
              <div className="pill-grid">
                {listing.menuHighlights.map((item) => (
                  <span className="pill-card" key={item}>
                    {item}
                  </span>
                ))}
              </div>
            </article>
          ) : null}

          {listing.history ? (
            <article className="detail-card">
              <h3>History</h3>
              <p>{listing.history}</p>
            </article>
          ) : null}

          {listing.importance ? (
            <article className="detail-card">
              <h3>Importance</h3>
              <p>{listing.importance}</p>
            </article>
          ) : null}

          <article className="detail-card">
            <h3>Reviews</h3>
            {reviews.length ? (
              <div className="card-grid">
                {reviews.map((review) => (
                  <article className="info-card" key={review._id}>
                    <div className="info-card-top">
                      <span className="tag">{review.authorName}</span>
                      <strong>{review.rating}/5</strong>
                    </div>
                    <p>{review.comment}</p>
                    {review.adminReply ? <p>Admin reply: {review.adminReply}</p> : null}
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">No reviews approved yet.</div>
            )}
            {user ? (
              <form className="dashboard-form" onSubmit={submitReview} style={{ marginTop: "1rem" }}>
                <input
                  placeholder="Your name"
                  value={reviewForm.authorName}
                  onChange={(e) => setReviewForm({ ...reviewForm, authorName: e.target.value })}
                />
                <select value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}>
                  <option value={5}>5</option>
                  <option value={4}>4</option>
                  <option value={3}>3</option>
                  <option value={2}>2</option>
                  <option value={1}>1</option>
                </select>
                <textarea
                  rows="4"
                  placeholder="Write your review"
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                />
                <button className="primary-button" type="submit">
                  Submit Review
                </button>
              </form>
            ) : (
              <p className="helper-text">Login to add your review.</p>
            )}
          </article>

          {message ? <p className="status-line">{message}</p> : null}

          {typeLabel === "Restaurant" ? <TableBookingCard listing={listing} slug={slug} /> : null}

          {data?.related?.length ? (
            <article className="detail-card">
              <h3>Nearby Suggestions</h3>
              <ListingCardGrid
                items={data.related}
                emptyText="No suggestions."
                detailBasePath={typeLabel === "Hotel" ? "/hotels" : typeLabel === "Dharamshala" ? "/dharamshalas" : typeLabel === "Restaurant" ? "/restaurants" : "/temples"}
              />
            </article>
          ) : null}
        </section>
      </main>
    </WebsiteShell>
  );
}

function TravelGuidePage() {
  const [data, setData] = useState({ sections: [] });

  useSeo("Omkareshwar Travel Guide | Chalo Omkareshwar", "About Omkareshwar, history, travel tips, local transportation and emergency information.", {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Omkareshwar Travel Guide"
  });

  useEffect(() => {
    api.get("/listings/guide").then((response) => setData(response.data));
  }, []);

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading
            eyebrow="Travel Guide"
            title="Digital Omkareshwar travel guide"
            subtitle="A simple and premium guide for pilgrims, tourists and local travelers."
          />
          <div className="detail-grid">
            {(data.sections || []).map((section) => (
              <article className="detail-card" key={section.key}>
                <h3>{section.title}</h3>
                <p>{section.text}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </WebsiteShell>
  );
}

function AttractionsPage() {
  const [data, setData] = useState({ attractions: [] });

  useSeo("Omkareshwar Attractions | Chalo Omkareshwar", "Omkareshwar Jyotirlinga, ghats, viewpoints and nearby attractions.", {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Omkareshwar Attractions"
  });

  useEffect(() => {
    api.get("/listings/attractions").then((response) => setData(response.data));
  }, []);

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading eyebrow="Local Attractions" title="Places to visit around Omkareshwar" subtitle="Explore sacred points, ghats and local sightseeing options." />
          <ListingCardGrid
            items={data.attractions}
            emptyText="No attractions available."
            detailPathResolver={(item) =>
              item.type === "hotel"
                ? `/hotels/${item.slug}`
                : item.type === "dharamshala"
                  ? `/dharamshalas/${item.slug}`
                  : item.type === "restaurant"
                    ? `/restaurants/${item.slug}`
                    : `/temples/${item.slug}`
            }
          />
        </section>
      </main>
    </WebsiteShell>
  );
}

function BlogPage() {
  const [blogs, setBlogs] = useState([]);

  useSeo("Omkareshwar Blog | Chalo Omkareshwar", "Travel guides, temple information, hotel recommendations and tourism updates for Omkareshwar.", {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Chalo Omkareshwar Blog"
  });

  useEffect(() => {
    api.get("/blogs").then((response) => setBlogs(response.data.blogs || []));
  }, []);

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading eyebrow="Blog" title="Travel and tourism articles" subtitle="SEO-friendly blog system for organic search growth." />
          <div className="card-grid">
            {blogs.map((post) => (
              <article className="info-card" key={post.slug}>
                <div className="card-media">
                  <ListingImage sources={[post.coverImage]} alt={post.title} label={post.title} />
                </div>
                <span className="tag">{post.category}</span>
                <h3>{post.title}</h3>
                <p>{post.excerpt}</p>
                <Link className="ghost-button full-width" to={`/blog/${post.slug}`}>
                  Read More
                </Link>
              </article>
            ))}
          </div>
        </section>
      </main>
    </WebsiteShell>
  );
}

function BlogDetailPage() {
  const { slug } = useParams();
  const [post, setPost] = useState(null);
  const [related, setRelated] = useState([]);

  useEffect(() => {
    api.get(`/blogs/${slug}`).then((response) => {
      setPost(response.data.blog);
      setRelated(response.data.related || []);
    });
  }, [slug]);

  useSeo(post?.title || "Blog Post", post?.excerpt || "", {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post?.title || "Blog Post"
  });

  if (!post) {
    return (
      <WebsiteShell>
        <main className="auth-wrap">
          <div className="auth-card">
            <span className="pill">Blog</span>
            <h1>Loading article...</h1>
          </div>
        </main>
      </WebsiteShell>
    );
  }

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <div className="detail-hero">
            <div>
              <span className="pill">{post.category}</span>
              <h1>{post.title}</h1>
              <p>{post.excerpt}</p>
            </div>
          </div>
          {post.coverImage ? (
            <div className="detail-cover">
              <ListingImage sources={[post.coverImage]} alt={post.title} label={post.title} />
            </div>
          ) : null}
          <article className="detail-card">
            <p>{post.content}</p>
          </article>
          {related.length ? (
            <article className="detail-card">
              <h3>Related Posts</h3>
              <div className="card-grid">
                {related.map((item) => (
                  <article className="info-card" key={item._id}>
                    <h4>{item.title}</h4>
                    <p>{item.excerpt}</p>
                    <Link className="ghost-button full-width" to={`/blog/${item.slug}`}>
                      Open
                    </Link>
                  </article>
                ))}
              </div>
            </article>
          ) : null}
        </section>
      </main>
    </WebsiteShell>
  );
}

function SeoLandingPage() {
  const { slug } = useParams();
  const location = useLocation();
  const [page, setPage] = useState(null);
  const [listings, setListings] = useState([]);
  const resolvedSlug = slug || location.pathname.replace(/^\//, "");

  useEffect(() => {
    api.get(`/seo/pages/${resolvedSlug}`).then((response) => {
      setPage(response.data.page);
      setListings(response.data.listings || []);
    });
  }, [resolvedSlug]);

  useSeo(page?.title || "SEO Page", page?.description || "", {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page?.title || "SEO Page"
  });

  if (!page) {
    return (
      <WebsiteShell>
        <main className="auth-wrap">
          <div className="auth-card">
            <span className="pill">SEO</span>
            <h1>Loading page...</h1>
          </div>
        </main>
      </WebsiteShell>
    );
  }

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <div className="detail-hero">
            <div>
              <span className="pill">SEO Landing Page</span>
              <h1>{page.title}</h1>
              <p>{page.description}</p>
              <div className="hero-actions">
                <Link className="primary-button" to="/ride">
                  Book Ride
                </Link>
                <Link className="ghost-button" to="/travel-guide">
                  Travel Guide
                </Link>
              </div>
            </div>
            <div className="detail-facts">
              <div>
                <strong>{page.listingType}</strong>
                <span>Primary Category</span>
              </div>
              <div>
                <strong>{listings.length}</strong>
                <span>Suggestions</span>
              </div>
              <div>
                <strong>{page.hero}</strong>
                <span>Focus</span>
              </div>
            </div>
          </div>
          <article className="detail-card" style={{ marginTop: "1rem" }}>
            <h3>Top results</h3>
            <ListingCardGrid
              items={listings}
              emptyText="No listings found."
              detailPathResolver={(item) =>
                item.type === "hotel"
                  ? `/hotels/${item.slug}`
                  : item.type === "dharamshala"
                    ? `/dharamshalas/${item.slug}`
                    : item.type === "restaurant"
                      ? `/restaurants/${item.slug}`
                      : `/temples/${item.slug}`
              }
            />
          </article>
        </section>
      </main>
    </WebsiteShell>
  );
}

const EMPTY_DRIVER_FORM = {
  name: "",
  mobile: "",
  email: "",
  address: "",
  vehicleType: "bike",
  vehicleNumber: "",
  licenseNumber: "",
  aadharNumber: "",
  experienceYears: "0",
  password: "",
  documents: { driverPhoto: "", licenseCopy: "", rcBook: "", aadharCard: "", vehiclePhoto: "", insuranceCopy: "" }
};

// Order matters: after a failed submit the page scrolls to the first of these that has a problem.
const DRIVER_FIELD_ORDER = ["name", "mobile", "email", "address", "vehicleType", "vehicleNumber", "licenseNumber", "aadharNumber", "experienceYears", "password", "driverPhoto", "licenseCopy", "rcBook"];

function checkDriverField(key, form) {
  const value = String(form[key] ?? "").trim();
  switch (key) {
    case "name":
      if (!value) return "Enter your full name.";
      if (value.length < 3) return "Name is too short.";
      return "";
    case "mobile":
      if (!value) return "Enter your 10-digit mobile number.";
      if (!/^[6-9]\d{9}$/.test(value)) return "Mobile number must be 10 digits and start with 6, 7, 8 or 9.";
      return "";
    case "email":
      if (!value) return "Enter your email address.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return "Enter a valid email like name@example.com.";
      return "";
    case "address":
      return value.length < 3 ? "Enter your town or area." : "";
    case "vehicleNumber":
      if (!value) return "Enter your vehicle number.";
      if (!/^[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{0,3}[ -]?\d{4}$/.test(value)) return "Use the format MP09 AB 1234.";
      return "";
    case "licenseNumber":
      if (!value) return "Enter your driving licence number.";
      if (value.replace(/[ -]/g, "").length < 8) return "Licence number looks too short.";
      return "";
    case "aadharNumber":
      if (!value) return "Enter your 12-digit Aadhar number.";
      if (!/^\d{12}$/.test(value)) return `Aadhar number must be exactly 12 digits (you entered ${value.length}).`;
      return "";
    case "experienceYears":
      if (value === "") return "Enter your years of experience (0 if none).";
      return Number(value) > 60 ? "Please enter a realistic number of years." : "";
    case "password":
      if (!value) return "Choose a login password.";
      return String(form.password).length < 8 ? "Password must be at least 8 characters." : "";
    case "driverPhoto":
      return form.documents.driverPhoto ? "" : "Upload your photo.";
    case "licenseCopy":
      return form.documents.licenseCopy ? "" : "Upload a copy of your driving licence.";
    case "rcBook":
      return form.documents.rcBook ? "" : "Upload the vehicle RC book.";
    default:
      return "";
  }
}

function DriverApplyPage() {
  const [form, setForm] = useState(EMPTY_DRIVER_FORM);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState({});
  const [uploadNames, setUploadNames] = useState({});
  const [formVersion, setFormVersion] = useState(0);

  const setError = (key, text) => setErrors((current) => ({ ...current, [key]: text }));

  const uploadDocument = async (key, file) => {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError(key, "That file is larger than 3 MB. Please choose a smaller photo or PDF.");
      return;
    }
    try {
      setMessage("");
      setError(key, "");
      setUploading((current) => ({ ...current, [key]: true }));
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read the file."));
        reader.readAsDataURL(file);
      });
      const { data } = await api.post("/uploads/driver-document", { dataUrl, filename: file.name });
      setForm((current) => ({ ...current, documents: { ...current.documents, [key]: data.url } }));
      setUploadNames((current) => ({ ...current, [key]: file.name }));
    } catch (error) {
      setError(key, error.response?.data?.message || error.message || "Upload failed. Please try again.");
    } finally {
      setUploading((current) => ({ ...current, [key]: false }));
    }
  };

  /**
   * Typing rules: numbers-only fields refuse letters (and show why) and stop at their length,
   * so a 13th Aadhar digit simply does not appear.
   */
  const type = (key, raw) => {
    let value = String(raw);
    const numeric = { mobile: 10, aadharNumber: 12, experienceYears: 2 };
    if (numeric[key]) {
      value = value.replace(/[\s-]/g, "");
      if (/\D/.test(value)) {
        setError(key, "Only numbers are allowed here. Letters and symbols cannot be typed.");
        return;
      }
      if (value.length > numeric[key]) {
        setError(key, `Maximum ${numeric[key]} digits.`);
        return;
      }
    } else if (key === "name") {
      if (/[^A-Za-zऀ-ॿ .'-]/.test(value)) {
        setError(key, "Only letters are allowed in the name.");
        return;
      }
      value = value.slice(0, 60);
    } else if (key === "vehicleNumber") {
      value = value.toUpperCase();
      if (/[^A-Z0-9 -]/.test(value)) {
        setError(key, "Only letters and numbers are allowed.");
        return;
      }
      value = value.slice(0, 13);
    } else if (key === "licenseNumber") {
      value = value.toUpperCase();
      if (/[^A-Z0-9 -]/.test(value)) {
        setError(key, "Only letters and numbers are allowed.");
        return;
      }
      value = value.slice(0, 20);
    }
    setForm((current) => ({ ...current, [key]: value }));
    setError(key, "");
  };

  const blur = (key) => setError(key, checkDriverField(key, form));

  const scrollTo = (key) => {
    const target = document.querySelector(`[data-field="${key}"]`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => target.querySelector("input, select")?.focus({ preventScroll: true }), 350);
  };

  const submitDriver = async (event) => {
    event.preventDefault();
    const found = {};
    for (const key of DRIVER_FIELD_ORDER) {
      const problem = checkDriverField(key, form);
      if (problem) found[key] = problem;
    }
    setErrors(found);
    const first = DRIVER_FIELD_ORDER.find((key) => found[key]);
    if (first) {
      setMessage("Please fix the highlighted fields.");
      scrollTo(first);
      return;
    }

    try {
      setLoading(true);
      setMessage("");
      const payload = { ...form, experienceYears: Number(form.experienceYears) || 0 };
      const { data } = await api.post("/auth/driver-apply", payload);
      setMessage(
        `Application submitted (status: ${data.driver.status}). ` +
          `Once the admin approves you, sign in at the driver login with your mobile number and this password.`
      );
      setUploadNames({});
      setErrors({});
      setFormVersion((current) => current + 1);
      setForm(EMPTY_DRIVER_FORM);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to submit driver application.");
    } finally {
      setLoading(false);
    }
  };

  const text = (key, label, props = {}) => (
    <label className={`field${errors[key] ? " has-error" : ""}`} data-field={key}>
      <span>{label}</span>
      <input
        value={form[key]}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => type(key, e.target.value)}
        onBlur={() => blur(key)}
        {...props}
      />
      {errors[key] ? <small className="field-error" role="alert">{errors[key]}</small> : null}
    </label>
  );

  const [showPassword, setShowPassword] = useState(false);
  const requiredKeys = DRIVER_FIELD_ORDER;
  const doneCount = requiredKeys.filter((key) => !checkDriverField(key, form)).length;
  const progress = Math.round((doneCount / requiredKeys.length) * 100);
  const VEHICLES = [
    { value: "bike", label: "Bike", hint: "1 passenger" },
    { value: "auto", label: "Auto", hint: "3 passengers" },
    { value: "cab", label: "Cab", hint: "4 passengers" },
    { value: "traveller", label: "Traveller", hint: "8-12 passengers" }
  ];
  const DOCUMENTS = [
    ["driverPhoto", "Your photo", true],
    ["licenseCopy", "Driving licence copy", true],
    ["rcBook", "Vehicle RC book", true],
    ["aadharCard", "Aadhar card", false],
    ["vehiclePhoto", "Vehicle photo", false],
    ["insuranceCopy", "Insurance copy", false]
  ];

  return (
    <WebsiteShell>
      <main className="page apply-page">
        <div className="apply-layout">
          <aside className="apply-aside">
            <span className="apply-pill">Become a Driver</span>
            <h1>Drive with Chalo Omkareshwar</h1>
            <p>Earn by taking pilgrims and visitors around Omkareshwar. Fixed commission, clear fares and rides sent straight to your phone.</p>
            <ul className="apply-perks">
              <li>
                <b>Rides near you</b>
                <span>Go online and get requests from riders close to you.</span>
              </li>
              <li>
                <b>Clear earnings</b>
                <span>See the fare, the commission and your take-home for every ride.</span>
              </li>
              <li>
                <b>Cash or QR</b>
                <span>Collect payment directly from the rider after the trip.</span>
              </li>
            </ul>
            <ol className="apply-steps">
              <li>
                <i>1</i> Fill this form and upload your documents
              </li>
              <li>
                <i>2</i> Our team verifies your details
              </li>
              <li>
                <i>3</i> Sign in with your mobile number and start driving
              </li>
            </ol>
          </aside>

          <div className="apply-main">
            <div className="apply-progress" aria-label={`Form ${progress}% complete`}>
              <div className="apply-progress-top">
                <strong>Driver registration</strong>
                <span>{progress}% complete</span>
              </div>
              <div className="apply-bar">
                <i style={{ width: `${progress}%` }} />
              </div>
            </div>

            {message ? <p className={`status-line${message.startsWith("Please fix") ? " error" : ""}`}>{message}</p> : null}

            <form className="apply-form" key={formVersion} onSubmit={submitDriver} noValidate>
              <section className="apply-card">
                <header>
                  <span>1</span>
                  <div>
                    <h2>Personal details</h2>
                    <p>As they appear on your licence.</p>
                  </div>
                </header>
                <div className="apply-grid">
                  {text("name", "Full name", { placeholder: "e.g. Ramesh Kumar", autoComplete: "name" })}
                  {text("mobile", "Mobile number", { inputMode: "numeric", placeholder: "10-digit mobile", autoComplete: "tel-national", maxLength: 10 })}
                  {text("email", "Email", { type: "email", placeholder: "name@example.com", autoComplete: "email" })}
                  {text("address", "Address", { placeholder: "Town / area" })}
                </div>
              </section>

              <section className="apply-card">
                <header>
                  <span>2</span>
                  <div>
                    <h2>Vehicle and licence</h2>
                    <p>Choose the vehicle you will drive.</p>
                  </div>
                </header>
                <div className="vehicle-picker" role="radiogroup" aria-label="Vehicle type" data-field="vehicleType">
                  {VEHICLES.map((vehicle) => (
                    <button
                      key={vehicle.value}
                      type="button"
                      role="radio"
                      aria-checked={form.vehicleType === vehicle.value}
                      className={form.vehicleType === vehicle.value ? "active" : ""}
                      onClick={() => setForm({ ...form, vehicleType: vehicle.value })}
                    >
                      <strong>{vehicle.label}</strong>
                      <small>{vehicle.hint}</small>
                    </button>
                  ))}
                </div>
                <div className="apply-grid">
                  {text("vehicleNumber", "Vehicle number", { placeholder: "MP09 AB 1234" })}
                  {text("licenseNumber", "Licence number", { placeholder: "e.g. MP0920200012345" })}
                  {text("aadharNumber", "Aadhar number", { inputMode: "numeric", placeholder: "12-digit Aadhar number", maxLength: 12 })}
                  {text("experienceYears", "Years of experience", { inputMode: "numeric", placeholder: "0", maxLength: 2 })}
                </div>
              </section>

              <section className="apply-card">
                <header>
                  <span>3</span>
                  <div>
                    <h2>Documents</h2>
                    <p>Photo or PDF, up to 3 MB each. Fields marked * are required.</p>
                  </div>
                </header>
                <div className="upload-grid">
                  {DOCUMENTS.map(([key, label, required]) => {
                    const done = Boolean(form.documents[key]);
                    return (
                      <label className={`upload-card${done ? " done" : ""}${errors[key] ? " has-error" : ""}`} key={key} data-field={key}>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          disabled={uploading[key]}
                          onChange={(e) => uploadDocument(key, e.target.files?.[0])}
                        />
                        <span className="upload-icon" aria-hidden="true">
                          {done ? "✓" : "+"}
                        </span>
                        <span className="upload-text">
                          <strong>
                            {label}
                            {required ? " *" : ""}
                          </strong>
                          <small className={errors[key] ? "field-error" : ""} role={errors[key] ? "alert" : undefined}>
                            {errors[key] || (uploading[key] ? "Uploading..." : done ? `Uploaded: ${uploadNames[key] || "file"}` : required ? "Tap to upload" : "Optional")}
                          </small>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="helper-text">
                  Your documents are stored privately and only our verification team can open them. See our <Link to="/privacy">Privacy Policy</Link>.
                </p>
              </section>

              <section className="apply-card">
                <header>
                  <span>4</span>
                  <div>
                    <h2>Create your login</h2>
                    <p>You will sign in with your mobile number and this password once approved.</p>
                  </div>
                </header>
                <label className={`field${errors.password ? " has-error" : ""}`} data-field="password">
                  <span>Login password</span>
                  <div className="password-box">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      value={form.password}
                      aria-invalid={Boolean(errors.password)}
                      onChange={(e) => {
                        setForm({ ...form, password: e.target.value });
                        setError("password", "");
                      }}
                      onBlur={() => blur("password")}
                    />
                    <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Hide password" : "Show password"}>
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  {errors.password ? <small className="field-error" role="alert">{errors.password}</small> : null}
                </label>
              </section>

              <button className="primary-button apply-submit" type="submit" disabled={loading || Object.values(uploading).some(Boolean)}>
                {loading ? "Submitting..." : "Submit application"}
              </button>
            </form>
          </div>
        </div>
      </main>
    </WebsiteShell>
  );
}

const money = (value) => String(Number(Number(value || 0).toFixed(2)));

/**
 * What the driver earns on a ride. The plain numbers are always visible; the arrow opens the working
 * (what the fare is made of, how the commission is calculated, and the take-home).
 */
function PayoutBox({ payout }) {
  if (!payout) return null;
  const p = payout;
  return (
    <div className="payout">
      <div className="payout-row">
        <span>Fare</span>
        <b>Rs {money(p.fare)}</b>
      </div>
      <div className="payout-row cut">
        <span>Commission {money(p.percent)}% (to the app)</span>
        <b>- Rs {money(p.commission)}</b>
      </div>
      <div className="payout-row net">
        <span>You get</span>
        <b>Rs {money(p.driverEarning)}</b>
      </div>
      <details className="payout-more">
        <summary>View breakdown</summary>
        <div className="payout-calc">
          <div className="payout-row">
            <span>Base fare</span>
            <span>Rs {money(p.parts.baseFare)}</span>
          </div>
          <div className="payout-row">
            <span>Distance fare ({money(p.parts.distanceKm)} km)</span>
            <span>Rs {money(p.parts.distanceFare)}</span>
          </div>
          <div className="payout-row">
            <span>Convenience fee</span>
            <span>Rs {money(p.parts.convenienceFee)}</span>
          </div>
          <div className="payout-row">
            <span>Taxes</span>
            <span>Rs {money(p.parts.taxes)}</span>
          </div>
          <div className="payout-row total">
            <span>Total fare (the rider pays)</span>
            <span>Rs {money(p.fare)}</span>
          </div>
          <div className="payout-row">
            <span>
              Commission {money(p.percent)}% of Rs {money(p.fare)}
            </span>
            <span>
              Rs {money(p.fare)} x {money(p.percent)} / 100 = Rs {money(p.commission)}
            </span>
          </div>
          <div className="payout-row net">
            <span>You get</span>
            <span>
              Rs {money(p.fare)} - Rs {money(p.commission)} = Rs {money(p.driverEarning)}
            </span>
          </div>
          <p className="helper-text">{p.final ? "This ride is paid, so this commission is final." : "The commission % is set by the admin and is locked when the ride is paid."}</p>
        </div>
      </details>
    </div>
  );
}

function DriverLoginPage() {
  const { driver, login } = useDriverAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ mobile: "", password: "" });
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  if (driver) {
    return <Navigate to="/driver/dashboard" replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    try {
      setLoading(true);
      setMessage("");
      setFailed(false);
      await login(form);
      navigate("/driver/dashboard");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to login driver.");
      // Wrong password or a locked account: the way out is right there.
      setFailed([401, 429].includes(error.response?.status));
    } finally {
      setLoading(false);
    }
  };

  return (
    <WebsiteShell>
      <main className="auth-wrap">
        <form className="auth-card" onSubmit={submit}>
          <span className="pill">Driver Portal</span>
          <h1>Driver login</h1>
          <p>Sign in with your registered mobile number and password.</p>
          <input
            placeholder="Mobile number"
            autoComplete="username"
            value={form.mobile}
            onChange={(e) => setForm({ ...form, mobile: e.target.value })}
          />
          <input
            type="password"
            placeholder="Password"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <button className="primary-button full-width" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Open Dashboard"}
          </button>
          {message ? <p className="status-line error">{message}</p> : null}
          {failed ? (
            <Link className="ghost-button full-width forgot-cta" to="/driver/forgot-password" state={{ identifier: form.mobile }}>
              Forgot password? Reset it with an OTP
            </Link>
          ) : (
            <p className="helper-text">
              <Link to="/driver/forgot-password" state={{ identifier: form.mobile }}>
                Forgot password?
              </Link>
            </p>
          )}
          <p className="helper-text">
            New driver? <Link to="/driver-apply">Apply here</Link>
          </p>
        </form>
      </main>
    </WebsiteShell>
  );
}

/** Forgot password: mobile or email, then the OTP that was emailed, then a new password. */
function DriverForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState(location.state?.identifier || "");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const say = (text, error = false) => {
    setMessage(text);
    setIsError(error);
  };

  const sendOtp = async (event) => {
    event?.preventDefault();
    if (!identifier.trim()) {
      say("Enter your registered mobile number or email.", true);
      return;
    }
    try {
      setLoading(true);
      const { data } = await driverApi.post("/drivers/auth/forgot-password", { identifier: identifier.trim() });
      say(data.message);
      setStep(2);
      setCooldown(60);
    } catch (error) {
      say(error.response?.data?.message || "Could not send the OTP. Please try again.", true);
    } finally {
      setLoading(false);
    }
  };

  const reset = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) return say("Enter the 6-digit OTP from your email.", true);
    if (password.length < 8) return say("New password must be at least 8 characters.", true);
    if (password !== confirm) return say("The two passwords do not match.", true);
    try {
      setLoading(true);
      const { data } = await driverApi.post("/drivers/auth/reset-password", { identifier: identifier.trim(), otp, newPassword: password });
      say(data.message);
      setStep(3);
    } catch (error) {
      say(error.response?.data?.message || "Could not reset the password.", true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <WebsiteShell>
      <main className="auth-wrap">
        <div className="auth-card">
          <span className="pill">Driver Portal</span>
          <h1>Reset your password</h1>

          {step === 1 ? (
            <form className="stack-form" onSubmit={sendOtp}>
              <p>Enter the mobile number or email you registered with. We will email a 6-digit OTP to the email address on your account.</p>
              <input placeholder="Mobile number or email" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
              <button className="primary-button full-width" type="submit" disabled={loading}>
                {loading ? "Sending..." : "Send OTP"}
              </button>
            </form>
          ) : null}

          {step === 2 ? (
            <form className="stack-form" onSubmit={reset}>
              <input
                inputMode="numeric"
                placeholder="6-digit OTP"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <input type="password" placeholder="New password (at least 8 characters)" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <input type="password" placeholder="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              <button className="primary-button full-width" type="submit" disabled={loading}>
                {loading ? "Saving..." : "Reset password"}
              </button>
              <div className="otp-links">
                <button type="button" className="link-button" disabled={cooldown > 0 || loading} onClick={sendOtp}>
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                </button>
                <button type="button" className="link-button" onClick={() => { setStep(1); setOtp(""); say(""); }}>
                  Use a different number or email
                </button>
              </div>
            </form>
          ) : null}

          {step === 3 ? (
            <div className="stack-form">
              <div className="success-mark">
                <Icon name="check" size={34} />
              </div>
              <button className="primary-button full-width" type="button" onClick={() => navigate("/driver/login")}>
                Go to driver login
              </button>
            </div>
          ) : null}

          {message ? <p className={`status-line${isError ? " error" : ""}`}>{message}</p> : null}
          {step !== 3 ? (
            <p className="helper-text">
              Remembered it? <Link to="/driver/login">Back to login</Link>
            </p>
          ) : null}
        </div>
      </main>
    </WebsiteShell>
  );
}

/** The driver's own profile (contact details) and password, inside the dashboard. */
function DriverProfilePanel({ profile, onSaved }) {
  const [form, setForm] = useState({ name: "", email: "", address: "", experienceYears: "0" });
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwMessage, setPwMessage] = useState({ text: "", error: false });
  const [pwSaving, setPwSaving] = useState(false);
  const loadedFor = useRef("");

  // Fill the form once per driver (not on every dashboard refresh, which would wipe what is being typed).
  useEffect(() => {
    if (!profile?._id || loadedFor.current === profile._id) return;
    loadedFor.current = profile._id;
    setForm({ name: profile.name || "", email: profile.email || "", address: profile.address || "", experienceYears: String(profile.experienceYears ?? 0) });
  }, [profile?._id]);

  const set = (key, value) => {
    if (key === "experienceYears") {
      if (/\D/.test(value)) return setErrors((e) => ({ ...e, [key]: "Only numbers are allowed here." }));
      value = value.slice(0, 2);
    }
    if (key === "name" && /[^A-Za-zऀ-ॿ .'-]/.test(value)) return setErrors((e) => ({ ...e, [key]: "Only letters are allowed in the name." }));
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
    setSaved("");
  };

  const save = async (event) => {
    event.preventDefault();
    const found = {};
    for (const key of ["name", "email", "address", "experienceYears"]) {
      const problem = checkDriverField(key, form);
      if (problem) found[key] = problem;
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      setSaving(true);
      const { data } = await driverApi.patch("/drivers/auth/profile", {
        name: form.name.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        experienceYears: Number(form.experienceYears)
      });
      setSaved(data.message);
      onSaved?.(data.driver);
    } catch (error) {
      setErrors({ form: error.response?.data?.message || "Could not save your profile." });
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (!pw.current) return setPwMessage({ text: "Enter your current password.", error: true });
    if (pw.next.length < 8) return setPwMessage({ text: "New password must be at least 8 characters.", error: true });
    if (pw.next !== pw.confirm) return setPwMessage({ text: "The new passwords do not match.", error: true });
    try {
      setPwSaving(true);
      const { data } = await driverApi.put("/drivers/auth/password", { currentPassword: pw.current, newPassword: pw.next });
      setPwMessage({ text: data.message, error: false });
      setPw({ current: "", next: "", confirm: "" });
    } catch (error) {
      setPwMessage({ text: error.response?.data?.message || "Could not change the password.", error: true });
    } finally {
      setPwSaving(false);
    }
  };

  const mask = (value) => (value ? `${"X".repeat(Math.max(0, String(value).length - 4))}${String(value).slice(-4)}` : "-");
  const field = (key, label, props = {}) => (
    <label className={`field${errors[key] ? " has-error" : ""}`}>
      <span>{label}</span>
      <input value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
      {errors[key] ? <small className="field-error" role="alert">{errors[key]}</small> : null}
    </label>
  );

  return (
    <details className="profile-panel">
      <summary>
        <Icon name="user" size={18} /> My profile and password
      </summary>
      <div className="profile-grid">
        <form className="profile-card" onSubmit={save} noValidate>
          <h3>Edit profile</h3>
          {field("name", "Full name", { autoComplete: "name" })}
          {field("email", "Email (OTP for a forgotten password is sent here)", { type: "email", autoComplete: "email" })}
          {field("address", "Address")}
          {field("experienceYears", "Years of experience", { inputMode: "numeric", maxLength: 2 })}
          {errors.form ? <p className="status-line error">{errors.form}</p> : null}
          {saved ? <p className="status-line">{saved}</p> : null}
          <button className="primary-button" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save profile"}
          </button>
          <p className="helper-text">
            Locked: mobile {profile?.mobile || "-"} &middot; {profile?.vehicleType} {profile?.vehicleNumber} &middot; licence {mask(profile?.licenseNumber)} &middot; Aadhar {mask(profile?.aadharNumber)}. To change these, contact the admin.
          </p>
        </form>

        <form className="profile-card" onSubmit={changePassword} noValidate>
          <h3>Change password</h3>
          <input type="password" placeholder="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          <input type="password" placeholder="New password (at least 8 characters)" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          <input type="password" placeholder="Confirm new password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          {pwMessage.text ? <p className={`status-line${pwMessage.error ? " error" : ""}`}>{pwMessage.text}</p> : null}
          <button className="primary-button" type="submit" disabled={pwSaving}>
            {pwSaving ? "Saving..." : "Change password"}
          </button>
          <p className="helper-text">
            Forgot your current password? <Link to="/driver/forgot-password">Reset it with an OTP</Link> (log out first).
          </p>
        </form>
      </div>
    </details>
  );
}

function timeAgo(value) {
  if (!value) return "";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
}

/** A small street map (OpenStreetMap) centred on one live position. */
function LiveMap({ lat, lng, title, updatedAt, href }) {
  const span = 0.008;
  const bbox = [lng - span, lat - span * 0.6, lng + span, lat + span * 0.6].map((n) => n.toFixed(5)).join(",");
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;

  return (
    <div className="live-map">
      <div className="live-map-head">
        <strong>{title}</strong>
        {updatedAt ? <span>Updated {timeAgo(updatedAt)}</span> : null}
      </div>
      <iframe title={title} src={src} loading="lazy" />
      <a className="link-button" href={href || `https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">
        Open in Google Maps
      </a>
    </div>
  );
}

const PAYMENT_CHOICE_LABELS = { cash: "Cash", qr: "QR / UPI", online: "Online" };
const paymentChoiceLabel = (choice) => PAYMENT_CHOICE_LABELS[choice] || "Cash";
/** A small set of line icons, used sparingly. */
function Icon({ name, size = 18 }) {
  const shapes = {
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16 9.5" /></>,
    x: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>,
    car: <><path d="M4 15v-3l2-5h12l2 5v3" /><rect x="3" y="15" width="18" height="4" rx="1" /><path d="M7 19v1.5M17 19v1.5" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
    route: <><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></>,
    wallet: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 14.5h2" /></>,
    star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
    alert: <><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17.5v.01" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ui-icon">
      {shapes[name]}
    </svg>
  );
}

/** A short two-tone warning beep (and a buzz on phones). Silent if the browser blocks audio. */
function playAlertSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      const beep = (at, freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
        gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + at);
        osc.stop(ctx.currentTime + at + 0.25);
      };
      beep(0, 440);
      beep(0.28, 330);
      setTimeout(() => ctx.close?.(), 900);
    }
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    /* sound is a bonus, never required */
  }
}

/** A centred pop-up for things the person must not miss (wrong PIN, for example). */
function AlertPopup({ alert, onClose }) {
  useEffect(() => {
    if (!alert) return undefined;
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alert]);

  if (!alert) return null;
  return (
    <div className="popup-backdrop" onClick={onClose}>
      <div className="popup-card" role="alertdialog" aria-modal="true" aria-label={alert.title} onClick={(event) => event.stopPropagation()}>
        <div className="popup-icon">
          <Icon name="alert" size={30} />
        </div>
        <h3>{alert.title}</h3>
        <p>{alert.message}</p>
        <button className="primary-button full-width" type="button" autoFocus onClick={onClose}>
          OK, got it
        </button>
      </div>
    </div>
  );
}

const statusText = (status = "") => String(status).replace(/_/g, " ");

function DriverDashboardPage() {
  const { driver, logout, setDriver } = useDriverAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState("");
  const [actionId, setActionId] = useState("");
  const [passengerMap, setPassengerMap] = useState(null);
  const [pins, setPins] = useState({});
  const [alertBox, setAlertBox] = useState(null);
  const [sharing, setSharing] = useState(() => {
    try {
      return window.localStorage.getItem("co_driver_sharing") === "1";
    } catch {
      return false;
    }
  });

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const { data } = await driverApi.get("/drivers/auth/dashboard");
      setDashboard(data);
    } catch (error) {
      setActionMessage(error.response?.data?.message || "Unable to load driver dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!driver) return;
    loadDashboard();
    const timer = setInterval(loadDashboard, 15000);
    return () => clearInterval(timer);
  }, [driver]);

  const bookings = dashboard?.bookings || [];
  const stats = dashboard?.stats || {};
  const isOnline = Boolean(dashboard?.driver?.isOnline);
  useDriverPresenceReporter(isOnline, setActionMessage);
  const liveRides = bookings.filter((item) => ["driver_assigned", "driver_reached", "ride_started"].includes(item.status));
  useDriverLocationReporter(
    liveRides.map((item) => item._id),
    sharing && liveRides.length > 0
  );

  const [tab, setTab] = useState("dashboard");
  const [rideTab, setRideTab] = useState("upcoming");
  const [supportOpen, setSupportOpen] = useState(false);
  const [support, setSupport] = useState({ message: "", sending: false, note: "" });
  const [supportPhone, setSupportPhone] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get("/site")
      .then(({ data }) => setSupportPhone(String(data?.supportPhone || "")))
      .catch(() => {});
  }, []);

  if (!driver) {
    return <Navigate to="/driver/login" replace />;
  }

  const togglePresence = async () => {
    try {
      setActionMessage("");
      if (isOnline) {
        const { data } = await driverApi.patch("/drivers/auth/presence", { online: false });
        setActionMessage(data.message);
      } else {
        const location = await requestCurrentPosition({ timeout: 12000 });
        if (!location) {
          setActionMessage("Allow location access in your browser, then press Go online again. We need it to send you nearby rides.");
          return;
        }
        const { data } = await driverApi.patch("/drivers/auth/presence", { online: true, location });
        setActionMessage(data.message);
      }
      await loadDashboard();
    } catch (error) {
      setActionMessage(error.response?.data?.message || "Could not change your online status.");
    }
  };

  const toggleSharing = () => {
    const next = !sharing;
    setSharing(next);
    try {
      window.localStorage.setItem("co_driver_sharing", next ? "1" : "0");
    } catch {
      /* storage can be unavailable in private mode */
    }
  };

  const runAction = async (bookingId, request, successText, popupTitle) => {
    try {
      setActionId(bookingId);
      setActionMessage("");
      await request();
      await loadDashboard();
      setActionMessage(successText);
    } catch (error) {
      const text = error.response?.data?.message || "Unable to update this ride.";
      if (popupTitle) {
        setAlertBox({ title: popupTitle, message: text });
        playAlertSound();
      } else {
        setActionMessage(text);
      }
    } finally {
      setActionId("");
    }
  };

  const respond = (bookingId, decision) =>
    runAction(
      bookingId,
      async () => {
        // Accepting sends the driver's current position so the rider's email can show where the driver is.
        const location = decision === "accept" ? await requestCurrentPosition({ timeout: 6000 }) : null;
        await driverApi.patch(`/drivers/auth/bookings/${bookingId}/respond`, { decision, location });
      },
      decision === "accept" ? "Ride accepted. Share your live location so the rider can see you coming." : "Ride rejected. It was offered to the next driver."
    );

  const startWithPin = (booking) =>
    runAction(
      booking._id,
      () => driverApi.patch(`/drivers/auth/bookings/${booking._id}/status`, { status: "ride_started", pin: pins[booking._id] || "" }),
      "PIN verified. Ride started.",
      "Wrong PIN"
    );

  const moveRide = (bookingId, status, successText) =>
    runAction(bookingId, () => driverApi.patch(`/drivers/auth/bookings/${bookingId}/status`, { status }), successText);

  const collectPayment = (bookingId) =>
    runAction(bookingId, () => driverApi.patch(`/drivers/auth/bookings/${bookingId}/collect-payment`, {}), "Payment marked as received.");

  /** Shows the passenger's latest shared position on a map, fetched fresh each time. */
  const showPassengerLocation = async (bookingId) => {
    try {
      setActionMessage("");
      const { data } = await driverApi.get(`/drivers/auth/bookings/${bookingId}/location`);
      if (!data.hasLocation) {
        setPassengerMap(null);
        setActionMessage("This passenger has not shared a live location. Use the pickup map instead.");
        return;
      }
      setPassengerMap({ id: bookingId, lat: data.location.lat, lng: data.location.lng, updatedAt: data.updatedAt, href: data.mapsLink });
    } catch (error) {
      setActionMessage(error.response?.data?.message || "Unable to load the passenger location.");
    }
  };

  const FINISHED = ["ride_completed", "payment_settled", "cancelled"];
  const requests = bookings.filter((item) => item.status === "pending");
  const inProgress = bookings.filter((item) => ["driver_assigned", "driver_reached", "ride_started"].includes(item.status));
  const upcomingRides = bookings.filter((item) => !FINISHED.includes(item.status));
  const pastRides = bookings.filter((item) => FINISHED.includes(item.status));
  const paidRides = bookings.filter((item) => item.paymentStatus === "paid");
  const initials = String(driver.name || "D").trim().slice(0, 1).toUpperCase();
  const whatsappNumber = supportPhone.replace(/\D/g, "");

  const sendSupport = async (event) => {
    event.preventDefault();
    if (!support.message.trim()) return;
    try {
      setSupport((current) => ({ ...current, sending: true, note: "" }));
      await api.post("/contact", {
        name: `${driver.name} (driver)`,
        email: driver.email || dashboard?.driver?.email || "",
        phone: driver.mobile,
        message: support.message
      });
      setSupport({ message: "", sending: false, note: "Message sent. Our team will reply by email." });
    } catch (error) {
      setSupport((current) => ({ ...current, sending: false, note: error.response?.data?.message || "Could not send your message. Please try again." }));
    }
  };

  const renderBookingCard = (booking) => {
    const busy = actionId === booking._id;
    const unpaid = booking.paymentStatus !== "paid";
    return (
      <article className="booking-card" key={booking._id}>
        <div className="booking-card-head">
          <div>
            <strong>{booking.bookingId}</strong>
            <p>
              {booking.pickup} -&gt; {booking.destination}
            </p>
          </div>
          <span className="badge">{statusText(booking.status)}</span>
        </div>
        <p>
          Passenger: {booking.user?.name || "-"} |{" "}
          {booking.user?.phone ? <a href={`tel:${booking.user.phone}`}>{booking.user.phone}</a> : booking.user?.email || "-"}
        </p>
        <p>
          Vehicle: {booking.vehicleType} | Payment: {paymentChoiceLabel(booking.paymentChoice)} ({booking.paymentStatus})
        </p>
        <PayoutBox payout={booking.payout} />
        {booking.paymentChoice === "qr" && unpaid && booking.paymentReference ? (
          <p className="helper-text">
            Rider reported a QR payment, reference <strong>{booking.paymentReference}</strong>. Check your UPI app, then confirm below.
          </p>
        ) : null}
        {booking.paymentChoice === "cash" && unpaid && ["ride_started", "ride_completed"].includes(booking.status) ? (
          <p className="helper-text">Collect Rs {booking.totalAmount} in cash from the passenger.</p>
        ) : null}
        <p>
          {booking.bookingDate} {booking.bookingTime}
        </p>
        <div className="map-links">
          <a href={buildMapsQuery(booking.pickup)} target="_blank" rel="noreferrer">
            Pickup map
          </a>
          <a href={buildMapsQuery(`${booking.pickup} to ${booking.destination}`)} target="_blank" rel="noreferrer">
            Route map
          </a>
          {["pending", "driver_assigned", "driver_reached", "ride_started"].includes(booking.status) ? (
            <button className="link-button" type="button" onClick={() => showPassengerLocation(booking._id)}>
              Passenger live location
            </button>
          ) : null}
        </div>
        {passengerMap?.id === booking._id ? (
          <LiveMap lat={passengerMap.lat} lng={passengerMap.lng} title="Passenger location" updatedAt={passengerMap.updatedAt} href={passengerMap.href} />
        ) : null}
        <div className="hero-actions">
          {booking.status === "pending" ? (
            <>
              <button className="primary-button" type="button" onClick={() => respond(booking._id, "accept")} disabled={busy}>
                Accept
              </button>
              <button className="ghost-button" type="button" onClick={() => respond(booking._id, "reject")} disabled={busy}>
                Reject
              </button>
            </>
          ) : null}
          {booking.status === "driver_assigned" ? (
            <>
              <button className="primary-button" type="button" onClick={() => moveRide(booking._id, "driver_reached", "Marked as arrived at pickup.")} disabled={busy}>
                I have reached pickup
              </button>
              <button className="ghost-button" type="button" onClick={() => respond(booking._id, "reject")} disabled={busy}>
                Reject
              </button>
            </>
          ) : null}
          {["driver_assigned", "driver_reached"].includes(booking.status) ? (
            <div className="pin-entry">
              <input
                inputMode="numeric"
                maxLength={4}
                placeholder="Rider's 4-digit PIN"
                aria-label="Rider's 4-digit PIN"
                value={pins[booking._id] || ""}
                onChange={(e) => setPins({ ...pins, [booking._id]: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              />
              <button className="primary-button" type="button" onClick={() => startWithPin(booking)} disabled={busy || (pins[booking._id] || "").length !== 4}>
                Verify PIN and start ride
              </button>
            </div>
          ) : null}
          {booking.status === "ride_started" ? (
            <button className="primary-button" type="button" onClick={() => moveRide(booking._id, "ride_completed", "Ride completed. Collect the payment next.")} disabled={busy}>
              Complete ride
            </button>
          ) : null}
          {["ride_completed", "payment_settled"].includes(booking.status) && unpaid ? (
            <button className="primary-button" type="button" onClick={() => collectPayment(booking._id)} disabled={busy}>
              {booking.paymentChoice === "qr" ? "QR payment received" : `Cash Rs ${booking.totalAmount} collected`}
            </button>
          ) : null}
        </div>
      </article>
    );
  };

  const renderRequest = (booking) => {
    const busy = actionId === booking._id;
    return (
      <article className="drv-request" key={booking._id}>
        <div className="drv-request-top">
          <span className="drv-avatar">{String(booking.user?.name || "?").trim().slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{booking.user?.name || "Passenger"}</strong>
            <span className="drv-fare">Rs {money(booking.totalAmount)} estimated</span>
          </div>
        </div>
        <ul className="drv-route">
          <li className="from">{booking.pickup}</li>
          <li className="to">{booking.destination}</li>
        </ul>
        <div className="drv-request-actions">
          <button className="drv-reject" type="button" onClick={() => respond(booking._id, "reject")} disabled={busy}>
            Reject
          </button>
          <button className="drv-accept" type="button" onClick={() => respond(booking._id, "accept")} disabled={busy}>
            Accept
          </button>
        </div>
      </article>
    );
  };

  const TABS = [
    { key: "dashboard", label: "Dashboard" },
    { key: "wallet", label: "Wallet" },
    { key: "rides", label: "My Rides" },
    { key: "profile", label: "Profile" }
  ];
  const visibleRides = rideTab === "upcoming" ? upcomingRides : pastRides;

  return (
    <WebsiteShell>
      <main className="page drv-page">
        <section className="section drv-shell">
          <div className="drv-welcome">
            <div>
              <span>Welcome back!</span>
              <h1>{driver.name}</h1>
              <p>
                {driver.vehicleType} | {driver.vehicleNumber}
              </p>
            </div>
            <span className="drv-avatar big">{initials}</span>
          </div>

          <nav className="drv-tabs" aria-label="Driver sections">
            {TABS.map((item) => (
              <button key={item.key} type="button" className={tab === item.key ? "active" : ""} onClick={() => setTab(item.key)}>
                {item.label}
                {item.key === "dashboard" && requests.length ? <b>{requests.length}</b> : null}
              </button>
            ))}
          </nav>

          {actionMessage ? <p className="status-line">{actionMessage}</p> : null}
          <AlertPopup alert={alertBox} onClose={() => setAlertBox(null)} />

          {tab === "dashboard" ? (
            <>
              <div className="drv-stats">
                <div>
                  <strong>{stats.todaysRides ?? 0}</strong>
                  <span>Today's Rides</span>
                </div>
                <div>
                  <strong>{stats.past7DaysRides ?? 0}</strong>
                  <span>Past 7 Days</span>
                </div>
                <div>
                  <strong>Rs {money(stats.weeklyEarnings)}</strong>
                  <span>7 Days Earnings</span>
                </div>
              </div>

              <div className={`share-card ${isOnline ? "on" : ""}`}>
                <div>
                  <strong>{isOnline ? "You are online" : "You are offline"}</strong>
                  <p>
                    {isOnline
                      ? "You will get ride requests that are close to you. Keep this page open so your location stays current."
                      : "Go online to start receiving ride requests near you. Your browser will ask for location permission."}
                  </p>
                </div>
                <button className={isOnline ? "ghost-button" : "primary-button"} type="button" onClick={togglePresence}>
                  {isOnline ? "Go offline" : "Go online"}
                </button>
              </div>

              {liveRides.length ? (
                <div className={`share-card ${sharing ? "on" : ""}`}>
                  <div>
                    <strong>{sharing ? "Sharing your live location with the rider" : "Live location is off"}</strong>
                    <p>
                      {sharing
                        ? "Keep this page open while you drive. The rider sees your position on their tracking map."
                        : "Turn it on so the rider can watch you arrive. Your browser will ask for location permission."}
                    </p>
                  </div>
                  <button className={sharing ? "ghost-button" : "primary-button"} type="button" onClick={toggleSharing}>
                    {sharing ? "Stop sharing" : "Share my live location"}
                  </button>
                </div>
              ) : null}

              <h2 className="drv-heading">Ride Requests</h2>
              <div className="drv-requests">
                {requests.map(renderRequest)}
                {!requests.length ? <div className="empty-state">{isOnline ? "No new requests right now. They will appear here." : "Go online to receive ride requests."}</div> : null}
              </div>

              {inProgress.length ? (
                <>
                  <h2 className="drv-heading">Your current rides</h2>
                  <div className="booking-list">{inProgress.map(renderBookingCard)}</div>
                </>
              ) : null}
            </>
          ) : null}

          {tab === "wallet" ? (
            <>
              <div className="drv-wallet-card">
                <span>Total Balance</span>
                <strong>Rs {money(stats.totalEarnings)}</strong>
                <small>
                  Your earnings after the {stats.commissionPercent ?? 0}% platform commission. Today: Rs {money(stats.todaysEarnings)} | Last 30 days: Rs {money(stats.monthlyEarnings)}
                </small>
                <div className="drv-wallet-actions">
                  {["Pay In", "Pay Out", "Withdraw"].map((label) => (
                    <button key={label} type="button" disabled title="Online payments are coming soon">
                      {label}
                      <em>Soon</em>
                    </button>
                  ))}
                </div>
              </div>
              <h2 className="drv-heading">Transaction History</h2>
              <div className="drv-history">
                {paidRides.map((booking) => (
                  <div className="drv-history-row" key={booking._id}>
                    <div>
                      <strong>Ride payment received</strong>
                      <span>
                        {booking.bookingId} | {booking.paidAt ? new Date(booking.paidAt).toLocaleString() : booking.bookingDate}
                      </span>
                      <span>
                        Fare Rs {money(booking.payout?.fare)} - commission Rs {money(booking.payout?.commission)}
                      </span>
                    </div>
                    <b className="plus">+Rs {money(booking.payout?.driverEarning)}</b>
                  </div>
                ))}
                {!paidRides.length ? <div className="empty-state">No payments yet. Completed and paid rides will show up here.</div> : null}
              </div>
            </>
          ) : null}

          {tab === "rides" ? (
            <>
              <div className="drv-segment">
                <button type="button" className={rideTab === "upcoming" ? "active" : ""} onClick={() => setRideTab("upcoming")}>
                  Upcoming ({upcomingRides.length})
                </button>
                <button type="button" className={rideTab === "past" ? "active" : ""} onClick={() => setRideTab("past")}>
                  Past Rides ({pastRides.length})
                </button>
              </div>
              <div className="booking-list">
                {visibleRides.map(renderBookingCard)}
                {!visibleRides.length ? <div className="empty-state">{rideTab === "upcoming" ? "No upcoming rides." : "No past rides yet."}</div> : null}
              </div>
            </>
          ) : null}

          {tab === "profile" ? (
            <>
              <div className="drv-profile-card">
                <span className="drv-avatar big">{initials}</span>
                <h2>{driver.name}</h2>
                <p>{driver.mobile}</p>
                <span className="drv-chip">
                  {driver.vehicleType} &bull; {driver.vehicleNumber}
                </span>
              </div>
              <div className="drv-stats">
                <div>
                  <strong>{stats.completedRides ?? 0}</strong>
                  <span>Total Rides</span>
                </div>
                <div>
                  <strong>Rs {money(stats.totalEarnings)}</strong>
                  <span>Earnings</span>
                </div>
                <div>
                  <strong>{stats.avgRating ? Number(stats.avgRating).toFixed(1) : "-"}</strong>
                  <span>Rating</span>
                </div>
              </div>

              <div className="drv-menu">
                <div className="drv-menu-row">
                  <div>
                    <strong>Driver Mode</strong>
                    <span>Switch back to user mode</span>
                  </div>
                  <button
                    type="button"
                    className="drv-switch on"
                    aria-label="Switch back to user mode"
                    onClick={() => {
                      logout();
                      navigate("/login");
                    }}
                  />
                </div>
                <button type="button" className="drv-menu-row" onClick={() => setTab("wallet")}>
                  <strong>Wallet</strong>
                  <span>Rs {money(stats.totalEarnings)}</span>
                </button>
                <button type="button" className="drv-menu-row" onClick={() => setSupportOpen((open) => !open)}>
                  <strong>Help &amp; Support</strong>
                  <span>{supportOpen ? "Close" : "Write to us"}</span>
                </button>
                {supportOpen ? (
                  <form className="drv-support" onSubmit={sendSupport}>
                    <textarea rows={4} placeholder="Tell us what you need help with" value={support.message} onChange={(e) => setSupport({ ...support, message: e.target.value })} />
                    <button className="primary-button" type="submit" disabled={support.sending || !support.message.trim()}>
                      {support.sending ? "Sending..." : "Send message"}
                    </button>
                    {support.note ? <p className="helper-text">{support.note}</p> : null}
                  </form>
                ) : null}
                {whatsappNumber ? (
                  <a className="drv-menu-row" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">
                    <strong>Chat Support</strong>
                    <span>WhatsApp</span>
                  </a>
                ) : (
                  <button type="button" className="drv-menu-row" onClick={() => setSupportOpen(true)}>
                    <strong>Chat Support</strong>
                    <span>Send us a message</span>
                  </button>
                )}
                <button type="button" className="drv-menu-row danger" onClick={logout}>
                  <strong>Logout</strong>
                </button>
              </div>

              <DriverProfilePanel
                profile={dashboard?.driver}
                onSaved={(updated) => {
                  setDriver((current) => ({ ...current, ...updated }));
                  loadDashboard();
                }}
              />
            </>
          ) : null}
        </section>
      </main>
    </WebsiteShell>
  );
}

function MyBookingsPage() {
  const { user } = useAuth();
  const { qr } = usePaymentOptions();
  const [bookings, setBookings] = useState([]);
  const [tableBookings, setTableBookings] = useState([]);
  const [activeTab, setActiveTab] = useState("current");
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [detail, setDetail] = useState(null);
  const [tableMessage, setTableMessage] = useState("");
  const [rideMessage, setRideMessage] = useState("");
  const [payingFor, setPayingFor] = useState("");
  const [confirmCancel, setConfirmCancel] = useState("");

  const activeRide = bookings.find((item) => ACTIVE_RIDE_STATUSES.includes(item.status));
  useLiveLocationReporter(activeRide?.bookingId, Boolean(activeRide?.shareLocation));

  const loadBookings = async () => {
    const { data } = await api.get("/bookings/mine");
    setBookings(data.bookings);
  };

  const loadTableBookings = async () => {
    const { data } = await api.get("/table-bookings/mine");
    setTableBookings(data.bookings || []);
  };

  const openBooking = async (bookingId) => {
    const { data } = await api.get(`/bookings/${bookingId}`);
    setSelectedBooking(data);
  };

  const openDetails = async (bookingId) => {
    try {
      const { data } = await api.get(`/bookings/${bookingId}`);
      setDetail(data);
    } catch {
      setRideMessage("Could not load the ride details.");
    }
  };

  // The Current tab always follows the ride that is on right now.
  useEffect(() => {
    if (activeTab !== "current") {
      setSelectedBooking(null);
      return;
    }
    if (!activeRide) {
      setSelectedBooking(null);
      return;
    }
    if (selectedBooking?.booking?.bookingId !== activeRide.bookingId) openBooking(activeRide.bookingId).catch(() => {});
  }, [activeTab, activeRide?.bookingId]);

  useEffect(() => {
    if (!user) return;
    loadBookings().catch(() => setBookings([]));
    loadTableBookings().catch(() => setTableBookings([]));
  }, [user]);

  // Keep the tracking panel (driver position, status) fresh while it is open.
  useEffect(() => {
    if (!selectedBooking) return undefined;
    const bookingId = selectedBooking.booking.bookingId;
    const timer = setInterval(() => {
      openBooking(bookingId).catch(() => {});
      loadBookings().catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [selectedBooking?.booking?.bookingId]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const cancelTable = async (bookingId) => {
    try {
      setTableMessage("");
      await api.patch(`/table-bookings/${bookingId}/cancel`);
      await loadTableBookings();
      setTableMessage(`Table booking ${bookingId} cancelled.`);
    } catch (error) {
      setTableMessage(error.response?.data?.message || "Unable to cancel this table booking.");
    }
  };

  const cancelRide = async (booking) => {
    try {
      setRideMessage("");
      await api.patch(`/bookings/${booking._id}/cancel`);
      setConfirmCancel("");
      await loadBookings();
      setSelectedBooking(null);
      setRideMessage(`Ride ${booking.bookingId} cancelled.`);
    } catch (error) {
      setRideMessage(error.response?.data?.message || "Unable to cancel this ride.");
    }
  };

  const chooseRidePayment = async (booking, method) => {
    try {
      setRideMessage("");
      if (booking.paymentChoice !== method) {
        await api.patch(`/bookings/${booking.bookingId}/payment-method`, { paymentMethod: method });
        await loadBookings();
      }
      setPayingFor(method === "qr" ? booking.bookingId : "");
    } catch (error) {
      setRideMessage(error.response?.data?.message || "Unable to change the payment method.");
    }
  };

  const toggleSharing = async (booking) => {
    try {
      setRideMessage("");
      if (booking.shareLocation) {
        await api.patch(`/bookings/${booking.bookingId}/sharing`, { share: false });
      } else {
        const position = await requestCurrentPosition();
        if (!position) {
          setRideMessage("Location permission was not granted, so nothing is being shared.");
          return;
        }
        await api.patch(`/bookings/${booking.bookingId}/location`, position);
      }
      await loadBookings();
      await openBooking(booking.bookingId);
    } catch (error) {
      setRideMessage(error.response?.data?.message || "Unable to change location sharing.");
    }
  };

  const filtered = bookings.filter((booking) => {
    if (activeTab === "current") return ACTIVE_RIDE_STATUSES.includes(booking.status);
    if (activeTab === "completed") return ["ride_completed", "payment_settled"].includes(booking.status);
    return booking.status === "cancelled";
  });
  const counts = {
    current: bookings.filter((b) => ACTIVE_RIDE_STATUSES.includes(b.status)).length,
    completed: bookings.filter((b) => ["ride_completed", "payment_settled"].includes(b.status)).length,
    cancelled: bookings.filter((b) => b.status === "cancelled").length
  };
  const tabMeta = { current: { label: "Current", icon: "clock" }, completed: { label: "Completed", icon: "check" }, cancelled: { label: "Cancelled", icon: "x" } };
  const vehicleName = (type) => ({ bike: "Bike", auto: "Auto", cab: "Cab", traveller: "Traveller" })[type] || type || "Ride";
  const when = (booking) => {
    const stamp = booking.createdAt || booking.updatedAt;
    return stamp ? new Date(stamp).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : booking.bookingDate || "";
  };

  const tracked = activeTab === "current" ? selectedBooking?.booking : null;
  const trackedActive = tracked ? ACTIVE_RIDE_STATUSES.includes(tracked.status) : false;
  const driverPoint = trackedActive && tracked?.driverLocation?.lat ? tracked.driverLocation : null;
  const info = detail?.booking;

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <div className="history-hero">
            <div>
              <span className="eyebrow">My Bookings</span>
              <h1>Your rides</h1>
              <p>Follow the ride you are on, and look back at the ones you have taken.</p>
            </div>
            <Link className="primary-button" to="/ride">
              <Icon name="route" size={16} /> Book a ride
            </Link>
          </div>
          <div className="history-tabs" role="tablist">
            {Object.entries(tabMeta).map(([tab, meta]) => (
              <button key={tab} role="tab" aria-selected={activeTab === tab} className={`history-tab ${activeTab === tab ? "active" : ""} t-${tab}`} onClick={() => setActiveTab(tab)} type="button">
                <Icon name={meta.icon} size={18} />
                <span>{meta.label}</span>
                <b>{counts[tab]}</b>
              </button>
            ))}
          </div>
          {rideMessage ? <p className="status-line">{rideMessage}</p> : null}
          <div className="ride-card-list">
            {filtered.map((booking) => {
              const canPay = booking.paymentStatus === "pending" && booking.status !== "cancelled";
              const canCancel = ["pending", "driver_assigned"].includes(booking.status);
              return (
                <article className={`ride-card s-${booking.status}`} key={booking._id}>
                  <header className="rc-head">
                    <span className="rc-vehicle">
                      <Icon name="car" size={16} /> {vehicleName(booking.vehicleType)}
                    </span>
                    <strong>{booking.bookingId}</strong>
                    <span className={`badge status-${booking.status}`}>{statusText(booking.status)}</span>
                  </header>
                  <div className="rc-route">
                    <div className="trip-row">
                      <i className="dotA" />
                      <div>
                        <small>Pickup</small>
                        <b>{booking.pickup}</b>
                      </div>
                    </div>
                    <div className="trip-row">
                      <i className="dotB" />
                      <div>
                        <small>Drop</small>
                        <b>{booking.destination}</b>
                      </div>
                    </div>
                  </div>
                  <footer className="rc-meta">
                    <span>
                      <Icon name="wallet" size={15} /> Rs {booking.totalAmount}
                    </span>
                    <span>
                      <Icon name="route" size={15} /> {booking.distanceKm} km
                    </span>
                    <span>
                      <Icon name="clock" size={15} /> {when(booking)}
                    </span>
                    <span className="rc-pay">
                      {paymentChoiceLabel(booking.paymentChoice)} &middot; {booking.paymentStatus}
                    </span>
                  </footer>
                  <div className="hero-actions">
                    {activeTab === "completed" ? (
                      <button className="primary-button" type="button" onClick={() => openDetails(booking.bookingId)}>
                        View more details
                      </button>
                    ) : null}
                    {activeTab === "current" ? (
                      <Link className="ghost-button" to="/ride">
                        Open ride map
                      </Link>
                    ) : null}
                    {canPay && qr ? (
                      <button className="ghost-button" type="button" onClick={() => chooseRidePayment(booking, "qr")}>
                        {booking.paymentChoice === "qr" ? "Pay with QR" : "Pay by QR instead"}
                      </button>
                    ) : null}
                    {canPay && booking.paymentChoice === "qr" ? (
                      <button className="ghost-button" type="button" onClick={() => chooseRidePayment(booking, "cash")}>
                        Pay cash instead
                      </button>
                    ) : null}
                    {canCancel && confirmCancel !== booking.bookingId ? (
                      <button className="ghost-button" type="button" onClick={() => setConfirmCancel(booking.bookingId)}>
                        Cancel ride
                      </button>
                    ) : null}
                  </div>
                  {confirmCancel === booking.bookingId ? (
                    <div className="confirm-row">
                      <span>
                        {booking.status === "pending"
                          ? "Cancel this ride?"
                          : "A driver is already assigned, so a cancellation fee may apply. Cancel anyway?"}
                      </span>
                      <button className="primary-button" type="button" onClick={() => cancelRide(booking)}>
                        Yes, cancel ride
                      </button>
                      <button className="ghost-button" type="button" onClick={() => setConfirmCancel("")}>
                        Keep ride
                      </button>
                    </div>
                  ) : null}
                  {payingFor === booking.bookingId && qr ? (
                    <QrPaymentPanel
                      qr={qr}
                      amount={booking.totalAmount}
                      bookingId={booking.bookingId}
                      reference={booking.paymentReference}
                      paid={booking.paymentStatus === "paid"}
                      onReported={loadBookings}
                    />
                  ) : null}
                </article>
              );
            })}
            {!filtered.length ? (
              <div className="empty-state">
                {activeTab === "current" ? (
                  <>
                    You are not on a ride right now. <Link to="/ride">Book one</Link>.
                  </>
                ) : (
                  `No ${activeTab} rides.`
                )}
              </div>
            ) : null}
          </div>

          {tracked ? (
            <div className="detail-panel live-panel">
              <h3>
                <Icon name="clock" size={18} /> Live status
              </h3>
              <StatusFlow currentStatus={tracked.status} bookingId={tracked.bookingId} />
              {["driver_assigned", "driver_reached"].includes(tracked.status) && tracked.startPin ? (
                <div className="pin-box compact">
                  <small>Share this PIN with your captain to start the ride</small>
                  <div className="pin-digits">
                    {String(tracked.startPin).split("").map((digit, index) => (
                      <span key={index}>{digit}</span>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="map-links">
                <a href={selectedBooking.maps.pickup} target="_blank" rel="noreferrer">Pickup location</a>
                <a href={selectedBooking.maps.destination} target="_blank" rel="noreferrer">Destination</a>
                <a href={selectedBooking.maps.route} target="_blank" rel="noreferrer">Route directions</a>
              </div>
              <div className="info-grid">
                <div className="mini-info">
                  <span>Driver</span>
                  <strong>{tracked.driver?.name || tracked.driverName || "Not assigned"}</strong>
                </div>
                <div className="mini-info">
                  <span>Contact</span>
                  <strong>
                    {tracked.driver?.mobile || tracked.driverContact ? (
                      <a href={`tel:${tracked.driver?.mobile || tracked.driverContact}`}>{tracked.driver?.mobile || tracked.driverContact}</a>
                    ) : (
                      "-"
                    )}
                  </strong>
                </div>
                <div className="mini-info">
                  <span>Vehicle</span>
                  <strong>{tracked.driver?.vehicleNumber || tracked.driverVehicleNumber || "-"}</strong>
                </div>
                <div className="mini-info">
                  <span>ETA</span>
                  <strong>{selectedBooking.tracking.etaMinutes} min</strong>
                </div>
              </div>

              {trackedActive ? (
                driverPoint ? (
                  <LiveMap
                    lat={driverPoint.lat}
                    lng={driverPoint.lng}
                    title="Your driver is here"
                    updatedAt={driverPoint.updatedAt}
                    href={selectedBooking.tracking.driverLocationLink}
                  />
                ) : (
                  <p className="helper-text">
                    {tracked.driver || tracked.driverName
                      ? "Your driver has not started sharing a live location yet. It will appear here automatically."
                      : "A driver is being assigned. Their live location will appear here once they accept."}
                  </p>
                )
              ) : null}

              {trackedActive ? (
                <div className="share-card inline">
                  <div>
                    <strong>{tracked.shareLocation ? "You are sharing your live location" : "Your live location is not shared"}</strong>
                    <p>
                      {tracked.shareLocation
                        ? "The driver can see where to pick you up. Keep this page open."
                        : "Share it so the driver can find you faster. You can stop at any time."}
                    </p>
                  </div>
                  <button className={tracked.shareLocation ? "ghost-button" : "primary-button"} type="button" onClick={() => toggleSharing(tracked)}>
                    {tracked.shareLocation ? "Stop sharing" : "Share my live location"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {info ? (
          <div className="popup-backdrop" onClick={() => setDetail(null)}>
            <div className="popup-card details-card" role="dialog" aria-modal="true" aria-label="Ride details" onClick={(event) => event.stopPropagation()}>
              <button className="popup-close" type="button" aria-label="Close" onClick={() => setDetail(null)}>
                <Icon name="close" size={18} />
              </button>
              <span className="rc-vehicle">
                <Icon name="car" size={16} /> {vehicleName(info.vehicleType)} &middot; {info.bookingId}
              </span>
              <h3>Ride details</h3>
              <div className="detail-section">
                <div className="detail-line">
                  <Icon name="user" size={18} />
                  <span>Captain</span>
                  <strong>{info.driver?.name || info.driverName || "-"}</strong>
                </div>
                <div className="detail-line">
                  <Icon name="phone" size={18} />
                  <span>Number</span>
                  <strong>
                    {info.driver?.mobile || info.driverContact ? (
                      <a href={`tel:${info.driver?.mobile || info.driverContact}`}>{info.driver?.mobile || info.driverContact}</a>
                    ) : (
                      "-"
                    )}
                  </strong>
                </div>
                <div className="detail-line">
                  <Icon name="car" size={18} />
                  <span>Vehicle</span>
                  <strong>
                    {vehicleName(info.driver?.vehicleType || info.vehicleType)} &middot; {info.driver?.vehicleNumber || info.driverVehicleNumber || "-"}
                  </strong>
                </div>
              </div>
              <div className="detail-section">
                <div className="detail-line">
                  <Icon name="wallet" size={18} />
                  <span>Fare</span>
                  <strong>Rs {info.totalAmount}</strong>
                </div>
                <div className="detail-line">
                  <Icon name="route" size={18} />
                  <span>Distance</span>
                  <strong>{info.distanceKm} km</strong>
                </div>
                <div className="detail-line">
                  <Icon name="wallet" size={18} />
                  <span>Payment</span>
                  <strong>
                    {paymentChoiceLabel(info.paymentChoice)} &middot; {info.paymentStatus}
                  </strong>
                </div>
                <div className="detail-line">
                  <Icon name="clock" size={18} />
                  <span>Booked</span>
                  <strong>{when(info)}</strong>
                </div>
                {info.rating?.stars ? (
                  <div className="detail-line">
                    <Icon name="star" size={18} />
                    <span>Your rating</span>
                    <strong>{info.rating.stars} / 5</strong>
                  </div>
                ) : null}
              </div>
              <div className="trip-card">
                <div className="trip-row">
                  <i className="dotA" />
                  <div>
                    <small>Pickup</small>
                    <b>{info.pickup}</b>
                  </div>
                </div>
                <div className="trip-row">
                  <i className="dotB" />
                  <div>
                    <small>Drop</small>
                    <b>{info.destination}</b>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <section className="section compact">
          <SectionHeading
            eyebrow="Restaurant Tables"
            title="Your table bookings"
            subtitle="Reservations you made at Omkareshwar restaurants."
          />
          {tableMessage ? <p className="status-line">{tableMessage}</p> : null}
          <div className="booking-list">
            {tableBookings.map((booking) => {
              const canPay = booking.paymentStatus === "pending" && booking.status !== "cancelled";
              return (
                <article className="booking-card" key={booking._id}>
                  <div className="booking-card-head">
                    <div>
                      <strong>{booking.bookingId}</strong>
                      <p>{booking.restaurantName}</p>
                    </div>
                    <span className="badge">{booking.status}</span>
                  </div>
                  <p>
                    {booking.guests} guest(s) | {booking.bookingDate} at {booking.bookingTime}
                  </p>
                  <p>
                    {booking.totalAmount ? `Estimated Rs ${booking.totalAmount} | ` : ""}
                    {booking.paymentChoice === "qr" ? "QR / UPI" : "Pay at the restaurant"} ({booking.paymentStatus})
                  </p>
                  {booking.notes ? <p>Note: {booking.notes}</p> : null}
                  <div className="hero-actions">
                    {canPay && qr && booking.totalAmount ? (
                      <button className="ghost-button" type="button" onClick={() => setPayingFor(payingFor === booking.bookingId ? "" : booking.bookingId)}>
                        {payingFor === booking.bookingId ? "Hide QR code" : "Pay with QR"}
                      </button>
                    ) : null}
                    {["pending", "confirmed"].includes(booking.status) ? (
                      <button className="ghost-button" type="button" onClick={() => cancelTable(booking.bookingId)}>
                        Cancel table
                      </button>
                    ) : null}
                  </div>
                  {payingFor === booking.bookingId && qr ? (
                    <QrPaymentPanel
                      qr={qr}
                      amount={booking.totalAmount}
                      bookingId={booking.bookingId}
                      kind="table"
                      reference={booking.paymentReference}
                      paid={booking.paymentStatus === "paid"}
                      onReported={loadTableBookings}
                    />
                  ) : null}
                </article>
              );
            })}
            {!tableBookings.length ? <div className="empty-state">No table bookings yet.</div> : null}
          </div>
        </section>
      </main>
    </WebsiteShell>
  );
}

function PaymentsPage() {
  const { user } = useAuth();
  const [payments, setPayments] = useState([]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  useEffect(() => {
    api.get("/payments/mine").then((response) => setPayments(response.data.payments));
  }, []);

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading eyebrow="Payments" title="Payment history" subtitle="Track online and cash payment status in one place." />
          <div className="table-grid">
            {payments.map((payment) => (
              <article className="info-card" key={payment._id}>
                <span className="badge">{payment.status}</span>
                <h3>{payment.booking?.bookingId}</h3>
                <p>
                  {payment.booking?.pickup} -&gt; {payment.booking?.destination}
                </p>
                <p>Amount: Rs {payment.amount}</p>
                <p>Method: {payment.paymentMethod}</p>
                <p>Transaction: {payment.transactionId || "-"}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </WebsiteShell>
  );
}

function NotificationsPage() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  useEffect(() => {
    api.get("/notifications/mine").then((response) => setNotifications(response.data.notifications));
  }, []);

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading eyebrow="Notifications" title="Live alerts" subtitle="Booking updates, payment updates and travel alerts." />
          <div className="notification-list">
            {notifications.map((item) => (
              <article className={`notification-card ${item.read ? "read" : ""}`} key={item._id}>
                <span className="badge">{item.type}</span>
                <h3>{item.title}</h3>
                <p>{item.message}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </WebsiteShell>
  );
}

function ProfilePage() {
  const { user, setUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ name: "", phone: "", address: "", language: "en" });
  const [ticketForm, setTicketForm] = useState({ subject: "", category: "general", message: "" });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!user) return;
    api.get("/profile").then((response) => {
      setProfile(response.data.user);
      setForm({
        name: response.data.user.name || "",
        phone: response.data.user.phone || "",
        address: response.data.user.address || "",
        language: response.data.user.language || "en"
      });
    });
    api.get("/profile/tickets").then((response) => setTickets(response.data.tickets));
  }, [user]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const saveProfile = async (event) => {
    event.preventDefault();
    const { data } = await api.put("/profile", form);
    setProfile(data.user);
    setUser(data.user);
    setMessage("Profile updated successfully.");
  };

  const submitTicket = async (event) => {
    event.preventDefault();
    const { data } = await api.post("/profile/tickets", ticketForm);
    setTickets((current) => [data.ticket, ...current]);
    setTicketForm({ subject: "", category: "general", message: "" });
    setMessage("Support ticket created.");
  };

  return (
    <WebsiteShell>
      <main className="page">
        <section className="section">
          <SectionHeading eyebrow="Profile" title="User profile and support" subtitle="Manage saved places and support requests." />
          <div className="profile-grid">
            <form className="auth-card" onSubmit={saveProfile}>
              <h3>Profile Details</h3>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
              </select>
              <button className="primary-button" type="submit">
                Save Profile
              </button>
            </form>

            <div className="auth-card">
              <h3>Saved Places</h3>
              <ListingCardGrid items={profile?.favorites || []} emptyText="No saved listings yet." />
            </div>

            <form className="auth-card" onSubmit={submitTicket}>
              <h3>Support Ticket</h3>
              <input
                placeholder="Subject"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              />
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
              >
                <option value="general">General</option>
                <option value="booking">Booking</option>
                <option value="payment">Payment</option>
                <option value="driver">Driver</option>
              </select>
              <textarea
                rows="5"
                placeholder="Describe your issue"
                value={ticketForm.message}
                onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
              />
              <button className="primary-button" type="submit">
                Submit Ticket
              </button>
            </form>
          </div>

          <div className="section">
            <SectionHeading eyebrow="Tickets" title="Your support history" subtitle="Track open and resolved support tickets." />
            <div className="notification-list">
              {tickets.map((ticket) => (
                <article className="notification-card" key={ticket._id}>
                  <span className="badge">{ticket.status}</span>
                  <h3>{ticket.subject}</h3>
                  <p>{ticket.message}</p>
                  <p>Admin note: {ticket.adminNote || "Waiting for admin response."}</p>
                  {ticket.notesHistory?.length ? (
                    <div className="history-stack">
                      {ticket.notesHistory.slice(0, 3).map((note, index) => (
                        <p key={`${ticket._id}-${index}`}>
                          {new Date(note.createdAt).toLocaleString()} - {note.status || "note"}: {note.note}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
          {message ? <p className="status-line">{message}</p> : null}
        </section>
      </main>
    </WebsiteShell>
  );
}

function NotFound() {
  return (
    <WebsiteShell>
      <main className="auth-wrap">
        <div className="auth-card">
          <span className="pill">404</span>
          <h1>Page not found</h1>
          <p>The route you opened does not exist yet.</p>
          <Link className="primary-button" to="/">
            Go Home
          </Link>
        </div>
      </main>
    </WebsiteShell>
  );
}

function PaymentResultPage({ type }) {
  const location = useLocation();
  const bookingId = new URLSearchParams(location.search).get("booking");

  return (
    <WebsiteShell>
      <main className="auth-wrap">
        <div className="auth-card">
          <span className="pill">{type === "success" ? "Payment Complete" : "Payment Cancelled"}</span>
          <h1>{type === "success" ? "Your online payment was successful" : "Your payment was cancelled"}</h1>
          <p>
            {type === "success"
              ? "If the payment was successful, the booking will be updated automatically in the system."
              : "You can go back and choose pay later or try again."}
          </p>
          {type === "success" && bookingId ? <p>Booking reference: {bookingId}</p> : null}
          <div className="hero-actions">
            <Link className="primary-button" to="/account">
              Go to My Account
            </Link>
            <Link className="ghost-button" to="/">
              Back Home
            </Link>
          </div>
        </div>
      </main>
    </WebsiteShell>
  );
}

export default function Website() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <span>Loading Chalo Omkareshwar...</span>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/driver-apply" element={<DriverApplyPage />} />
        <Route path="/privacy" element={<LegalRoute page="privacy" />} />
        <Route path="/terms" element={<LegalRoute page="terms" />} />
        <Route path="/refund-policy" element={<LegalRoute page="refund" />} />
        <Route path="/contact" element={<ContactRoute />} />
        <Route path="/list-your-business" element={<BusinessRoute />} />
      <Route path="/driver/login" element={<DriverLoginPage />} />
      <Route path="/driver/forgot-password" element={<DriverForgotPasswordPage />} />
      <Route path="/driver/dashboard" element={<DriverDashboardPage />} />
      <Route path="/account" element={<DashboardPage />} />
      <Route path="/dashboard" element={<Navigate to="/account" replace />} />
      <Route path="/hotels" element={<HotelPage />} />
      <Route path="/hotels/:slug" element={<HotelDetailRoute />} />
      <Route path="/dharamshalas" element={<DharamshalaPage />} />
      <Route path="/dharamshalas/:slug" element={<DharamshalaDetailRoute />} />
      <Route path="/restaurants" element={<RestaurantPage />} />
      <Route path="/restaurants/:slug" element={<RestaurantDetailRoute />} />
      <Route path="/temples" element={<TemplePage />} />
      <Route path="/temples/:slug" element={<TempleDetailRoute />} />
      <Route path="/parikrama" element={<ParikramaPage />} />
      <Route path="/around-me" element={<AroundMePage />} />
      <Route path="/travel-guide" element={<TravelGuidePage />} />
      <Route path="/attractions" element={<AttractionsPage />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/:slug" element={<BlogDetailPage />} />
      <Route path="/indore-to-omkareshwar-cab" element={<SeoLandingPage />} />
      <Route path="/cheap-hotels-in-omkareshwar" element={<SeoLandingPage />} />
      <Route path="/best-dharamshala-in-omkareshwar" element={<SeoLandingPage />} />
      <Route path="/restaurants-near-omkareshwar-temple" element={<SeoLandingPage />} />
      <Route path="/seo/:slug" element={<SeoLandingPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/my-bookings" element={<MyBookingsPage />} />
      <Route path="/payments" element={<PaymentsPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/book" element={<Navigate to="/ride" replace />} />
        <Route path="/ride" element={<RideRoute />} />
      <Route path="/payment/success" element={<PaymentResultPage type="success" />} />
      <Route path="/payment/cancelled" element={<PaymentResultPage type="cancelled" />} />
      <Route path="/category/:type" element={<CategoryPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
