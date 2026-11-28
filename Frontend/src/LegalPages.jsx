import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "./api/client";

/**
 * Policy pages and the public contact form.
 *
 * Business details (support email/phone, address, grievance officer) come from
 * GET /api/site, which reads environment variables, so they can be changed in the
 * hosting dashboard without rebuilding the site. Anything left empty is not shown.
 *
 * These texts describe what the platform actually does today. They are a solid
 * starting point, but the business owner should have them reviewed by a lawyer
 * before launch (the "Last updated" date below should be bumped on every change).
 */
export const POLICY_UPDATED = "28 November 2026";

const DEFAULT_SITE = {
  businessName: "Chalo Omkareshwar",
  legalName: "Chalo Omkareshwar",
  supportEmail: "",
  supportPhone: "",
  address: "",
  grievanceOfficer: "",
  grievanceEmail: "",
  jurisdiction: "",
  cancellationFeeMin: 20,
  cancellationFeePercent: 15
};

let cachedSite = null;

export function useSite() {
  const [site, setSite] = useState(cachedSite || DEFAULT_SITE);

  useEffect(() => {
    if (cachedSite) return undefined;
    let cancelled = false;
    api
      .get("/site")
      .then((response) => {
        cachedSite = { ...DEFAULT_SITE, ...response.data };
        if (!cancelled) setSite(cachedSite);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return site;
}

function contactLines(site) {
  const lines = [];
  if (site.supportEmail) lines.push(`Email: ${site.supportEmail}`);
  if (site.supportPhone) lines.push(`Phone: ${site.supportPhone}`);
  if (site.address) lines.push(`Address: ${site.address}`);
  return lines;
}

function buildDocuments(site) {
  const name = site.businessName;
  const legal = site.legalName;
  const fee = `the greater of Rs ${site.cancellationFeeMin} or ${site.cancellationFeePercent}% of the fare`;
  const grievance = site.grievanceOfficer
    ? `${site.grievanceOfficer}${site.grievanceEmail ? `, ${site.grievanceEmail}` : ""}`
    : "our team through the Contact page";

  return {
    privacy: {
      title: "Privacy Policy",
      intro: `${legal} ("${name}", "we", "us") runs this website and the ride, stay and food booking services on it. This policy explains what personal information we collect, why we collect it, who sees it and what choices you have. By creating an account or making a booking you agree to it.`,
      sections: [
        {
          heading: "1. Information we collect",
          items: [
            "Account details: your name, email address, phone number, address and password (stored only as a one-way hash, never in readable form).",
            "Booking details: pickup and destination, vehicle type, travel date, notes, table reservation details, and the fare and payment method you choose.",
            "Location: only if you tick \"Share my live location\" or press \"Share my live location\" on a ride. Your position is sent while the ride is active, and you can stop sharing at any time. Drivers who go online share their position the same way so we can find the nearest driver.",
            "Payment information: for QR/UPI payments, the transaction (UTR) number you type. We do not collect or store card, UPI PIN or bank login details.",
            "Driver and business applications: documents and identity details you submit (for example driving licence, vehicle papers, Aadhaar number, business details). These are used only to verify you.",
            "Technical data: basic server logs (IP address, browser, pages requested) used for security and fault finding. We keep a sign-in token in your browser's local storage so you stay logged in; we do not use advertising or tracking cookies."
          ]
        },
        {
          heading: "2. Why we use it",
          items: [
            "To create your account, take and manage bookings, match you with a driver, and show your driver's position on a map.",
            "To contact you about your booking by email (confirmation, driver details, arrival, completion, cancellation, payment).",
            "To verify drivers and businesses before they are listed.",
            "To keep the service safe, prevent fraud and abuse, resolve disputes and meet legal obligations.",
            "To answer your messages and support requests."
          ]
        },
        {
          heading: "3. Who we share it with",
          items: [
            "Your driver receives your name, phone number, pickup, destination and (if you share it) your live location, only for the ride.",
            "A restaurant you book a table with receives your name, phone number, party size, date and time.",
            "Service providers that run the platform for us: our database host (MongoDB Atlas), our email provider (Resend), and OpenStreetMap, which draws the tracking map. They may process data only to provide their service to us.",
            "Authorities, when the law requires it or to protect the safety of riders and drivers.",
            "We do not sell your personal information."
          ]
        },
        {
          heading: "4. How long we keep it",
          items: [
            "Account and booking records are kept while your account is active and for up to 3 years afterwards for accounting, dispute and legal reasons, unless the law requires longer.",
            "Live location is overwritten as the ride progresses and is cleared when you stop sharing or the ride ends. We do not keep a location history.",
            "You can ask us to delete your account at any time (see section 6)."
          ]
        },
        {
          heading: "5. Security",
          items: [
            "Traffic to the website is encrypted (HTTPS). Passwords are hashed. Sign-in attempts are rate-limited and accounts are temporarily locked after repeated wrong passwords.",
            "Access to the admin area is restricted to authorised staff. No system is perfectly secure; if we learn of a breach that affects you we will tell you and the authorities as the law requires."
          ]
        },
        {
          heading: "6. Your rights and choices",
          items: [
            "Access and correct your details from your Profile page.",
            "Withdraw consent, ask for a copy of your data, or ask us to delete your account and personal data by contacting us. We will act within a reasonable time and tell you if the law requires us to keep some records.",
            "Turn location sharing off whenever you like; the booking still works, the driver just uses the pickup address you typed.",
            "You may complain to us about how we handle your data (section 9)."
          ]
        },
        {
          heading: "7. Children",
          items: ["The service is meant for adults. Please do not create an account for a child under 18; a parent or guardian should book on their behalf."]
        },
        {
          heading: "8. Changes to this policy",
          items: [`We may update this policy. The date at the top shows when it last changed. If a change is significant we will tell you on the website or by email.`]
        },
        {
          heading: "9. Contact and grievances",
          items: [
            `For any privacy question, correction, deletion request or complaint, contact ${grievance}.`,
            ...contactLines(site),
            "We aim to acknowledge complaints within 48 hours and resolve them within 15 days."
          ]
        }
      ]
    },

    terms: {
      title: "Terms & Conditions",
      intro: `These terms govern your use of ${name}, operated by ${legal}. By using the website, creating an account or making a booking you accept them. If you do not agree, please do not use the service.`,
      sections: [
        {
          heading: "1. What we do",
          items: [
            `${name} is an online platform for travellers in Omkareshwar. It lets you book local rides with independent drivers, reserve tables at restaurants, and find stays, temples and travel information.`,
            "Drivers, hotels, dharamshalas and restaurants are independent businesses. We connect you with them and take bookings; they provide the actual ride, room or meal."
          ]
        },
        {
          heading: "2. Your account",
          items: [
            "You must be at least 18 and give accurate details. Keep your password private; you are responsible for activity on your account.",
            "We may suspend or close accounts that give false information, misuse the service or harm others."
          ]
        },
        {
          heading: "3. Rides",
          items: [
            "Fares shown before booking are estimates based on distance, vehicle type and our current price list. Tolls, waiting time or route changes agreed with the driver may change the final amount.",
            "A ride request is offered to nearby drivers one at a time. A booking is confirmed for you once a driver accepts it; until then we are still finding a driver and we may not be able to find one.",
            "Be ready at the pickup point. A driver may cancel if they cannot reach you or it is unsafe to continue.",
            "Behave respectfully and lawfully in vehicles. Drivers may refuse or end a ride for unsafe or abusive behaviour."
          ]
        },
        {
          heading: "4. Table reservations, stays and listings",
          items: [
            "Table reservations are requests until the restaurant confirms them. The amount shown is an estimate; you pay the restaurant's final bill.",
            "We work to keep listings accurate (prices, timings, contact details) but they are supplied by businesses and can change. Please confirm important details directly before you travel."
          ]
        },
        {
          heading: "5. Payments",
          items: [
            "You can pay in cash (to the driver after the ride, or at the restaurant) or by scanning our QR code with any UPI app. After a QR payment, enter the transaction number so we can match it; the booking is marked paid once we or your driver confirm the money arrived.",
            "Online payment through a payment gateway is coming soon and is not available yet.",
            "Cancellations and refunds are covered by our Refund & Cancellation Policy."
          ]
        },
        {
          heading: "6. Drivers and business partners",
          items: [
            "Drivers must hold a valid licence, vehicle registration and insurance, and provide truthful documents. We may reject, suspend or remove a driver or business at any time, including after complaints.",
            "Drivers are independent and not our employees. They set up their own tax, licence and insurance obligations and must follow traffic laws and our safety rules.",
            "Partners must keep their listing information accurate and honour confirmed bookings."
          ]
        },
        {
          heading: "7. Acceptable use",
          items: [
            "Do not misuse the service: no false bookings, no attempts to break into accounts or systems, no scraping, no harassment, and no use for anything unlawful."
          ]
        },
        {
          heading: "8. Our responsibility",
          items: [
            "We take reasonable care to run the platform, but we do not guarantee it will always be available or error-free, or that a driver will always be found.",
            "To the extent the law allows, we are not liable for the acts or omissions of drivers, hotels or restaurants, for delays beyond our control, or for indirect losses. Nothing here limits any right you have under Indian consumer law that cannot be excluded.",
            "In an emergency, contact the police (112) or the relevant emergency service first."
          ]
        },
        {
          heading: "9. Changes, ending and law",
          items: [
            "We may update these terms; continued use after an update means you accept it. Bookings already made stay under the terms in force when you made them.",
            site.jurisdiction
              ? `These terms are governed by the laws of India. Courts at ${site.jurisdiction} have jurisdiction, subject to any rights you have as a consumer.`
              : "These terms are governed by the laws of India, subject to any rights you have as a consumer.",
            `Questions about these terms: ${contactLines(site).join(", ") || "use the Contact page"}.`
          ]
        }
      ]
    },

    refund: {
      title: "Refund & Cancellation Policy",
      intro: "This policy explains when you can cancel a booking, what it costs, and how refunds work. It applies to rides and table reservations made on this website.",
      sections: [
        {
          heading: "1. Cancelling a ride",
          items: [
            "Before a driver has accepted your ride: free. Open My Bookings and press Cancel ride.",
            `After a driver has accepted (driver assigned or arrived): a cancellation fee of ${fee} applies, because the driver has set out for you.`,
            "Once the ride has started it cannot be cancelled from the website. Speak to your driver or contact support.",
            "If the driver cancels, or we cannot find a driver, you are not charged."
          ]
        },
        {
          heading: "2. Cancelling a table reservation",
          items: [
            "You can cancel from My Bookings any time before you are seated. There is no cancellation charge from us. Please cancel early so the restaurant can release the table.",
            "If a restaurant asks for an advance deposit directly, its own refund terms apply to that deposit."
          ]
        },
        {
          heading: "3. How refunds work",
          items: [
            "Cash: nothing is charged online, so there is nothing to refund. If you paid cash by mistake, contact us with your booking number.",
            "QR / UPI: if you paid by QR and the booking is then cancelled free of charge, or you were charged more than the fare, we will refund the amount (less any cancellation fee) to the UPI account that paid. Refunds are started within 7 working days of the request being approved and usually reach you within 5-7 working days after that.",
            "To request a refund, use the Contact page or reply to your booking email with your booking number and the transaction (UTR) number.",
            "Online payments (when they launch) will be refunded to the original payment method."
          ]
        },
        {
          heading: "4. Not refundable",
          items: [
            "Rides that were completed as booked, and cancellation fees properly charged under section 1.",
            "No-shows: if you are not at the pickup point and cannot be reached after a reasonable wait, the driver may end the booking and the cancellation fee applies."
          ]
        },
        {
          heading: "5. Problems with a ride or booking",
          items: [
            "If something went wrong (overcharge, wrong vehicle, unsafe driving, a restaurant not honouring your table), tell us within 7 days with your booking number. We will look into it with the driver or restaurant and tell you the outcome by email.",
            ...contactLines(site)
          ]
        }
      ]
    }
  };
}

export function LegalDocument({ page }) {
  const site = useSite();
  const doc = buildDocuments(site)[page];

  useEffect(() => {
    if (doc) document.title = `${doc.title} | ${site.businessName}`;
  }, [doc, site.businessName]);

  if (!doc) return null;

  return (
    <main className="page legal-page">
      <article className="legal-doc">
        <header>
          <span className="eyebrow">{site.businessName}</span>
          <h1>{doc.title}</h1>
          <p className="legal-updated">Last updated: {POLICY_UPDATED}</p>
          <p>{doc.intro}</p>
        </header>
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            <ul>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <nav className="legal-links" aria-label="Other policies">
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms &amp; Conditions</Link>
          <Link to="/refund-policy">Refund &amp; Cancellation</Link>
          <Link to="/contact">Contact us</Link>
        </nav>
      </article>
    </main>
  );
}

export function ContactPage() {
  const site = useSite();
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    document.title = `Contact us | ${site.businessName}`;
  }, [site.businessName]);

  const submit = async (event) => {
    event.preventDefault();
    try {
      setBusy(true);
      setNotice(null);
      const { data } = await api.post("/contact", form);
      setNotice({ ok: true, text: data.message });
      setForm({ name: "", email: "", phone: "", message: "" });
    } catch (error) {
      setNotice({ ok: false, text: error.response?.data?.message || "Could not send your message. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page legal-page">
      <article className="legal-doc">
        <header>
          <span className="eyebrow">{site.businessName}</span>
          <h1>Contact us</h1>
          <p>Questions about a booking, a refund, your data or listing your business? Write to us and we will reply by email.</p>
          {contactLines(site).map((line) => (
            <p key={line} className="legal-updated">
              {line}
            </p>
          ))}
        </header>
        <form className="dashboard-form" onSubmit={submit}>
          <label className="field">
            <span>Your name</span>
            <input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="field">
            <span>Email</span>
            <input required type="email" maxLength={160} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="field">
            <span>Phone (optional)</span>
            <input maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label className="field">
            <span>Message (include your booking number if you have one)</span>
            <textarea required rows={5} maxLength={2000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </label>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Sending..." : "Send message"}
          </button>
          {notice ? <p className={`status-line ${notice.ok ? "" : "error"}`}>{notice.text}</p> : null}
        </form>
      </article>
    </main>
  );
}

/** Footer shown on every page: real policy links and only the contact details that are configured. */
export function SiteFooter() {
  const site = useSite();
  const lines = contactLines(site).filter((line) => !line.startsWith("Address:"));

  return (
    <footer className="site-footer">
      <div>
        <strong>{site.businessName}</strong>
        <p>Rides, stays, food and temple guidance across Omkareshwar.</p>
        {site.address ? <p>{site.address}</p> : null}
      </div>
      <div className="footer-links">
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/terms">Terms &amp; Conditions</Link>
        <Link to="/refund-policy">Refund &amp; Cancellation</Link>
        <Link to="/contact">Contact us</Link>
        <Link to="/driver-apply">Drive with us</Link>
        <Link to="/list-your-business">List your business</Link>
      </div>
      <div>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p className="footer-fine">&copy; {new Date().getFullYear()} {site.legalName}</p>
      </div>
    </footer>
  );
}

export function BusinessApplyPage() {
  const site = useSite();
  const empty = {
    businessType: "hotel",
    businessName: "",
    ownerName: "",
    phone: "",
    email: "",
    address: "",
    area: "",
    startingPrice: "",
    mapsLink: "",
    website: "",
    description: ""
  };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  useEffect(() => {
    document.title = `List your business | ${site.businessName}`;
  }, [site.businessName]);

  const submit = async (event) => {
    event.preventDefault();
    try {
      setBusy(true);
      setNotice(null);
      const { data } = await api.post("/business-applications", form);
      setNotice({ ok: true, text: data.message });
      setForm(empty);
    } catch (error) {
      setNotice({ ok: false, text: error.response?.data?.message || "Could not send your application. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page legal-page">
      <article className="legal-doc">
        <header>
          <span className="eyebrow">{site.businessName}</span>
          <h1>List your business</h1>
          <p>
            Own a hotel, dharamshala or restaurant in or near Omkareshwar? Apply to be listed. Our team reviews every
            application and emails you the result. Listing is reviewed manually, so please give accurate details.
          </p>
        </header>
        <form className="driver-form" onSubmit={submit}>
          <div className="form-section-title">Your business</div>
          <label className="field">
            <span>Type *</span>
            <select value={form.businessType} onChange={set("businessType")}>
              <option value="hotel">Hotel</option>
              <option value="dharamshala">Dharamshala</option>
              <option value="restaurant">Restaurant</option>
            </select>
          </label>
          <label className="field">
            <span>Business name *</span>
            <input required maxLength={120} value={form.businessName} onChange={set("businessName")} />
          </label>
          <label className="field">
            <span>Address *</span>
            <input required maxLength={300} value={form.address} onChange={set("address")} />
          </label>
          <label className="field">
            <span>Area / landmark</span>
            <input maxLength={120} placeholder="e.g. Near Gomukh Ghat" value={form.area} onChange={set("area")} />
          </label>
          <label className="field">
            <span>Starting price (Rs per night / per person)</span>
            <input type="number" min="0" value={form.startingPrice} onChange={set("startingPrice")} />
          </label>
          <label className="field">
            <span>Google Maps link</span>
            <input maxLength={500} placeholder="https://maps.google.com/..." value={form.mapsLink} onChange={set("mapsLink")} />
          </label>
          <label className="field">
            <span>Website (optional)</span>
            <input maxLength={200} value={form.website} onChange={set("website")} />
          </label>
          <div className="form-section-title">About you</div>
          <label className="field">
            <span>Your name *</span>
            <input required maxLength={100} value={form.ownerName} onChange={set("ownerName")} />
          </label>
          <label className="field">
            <span>Phone *</span>
            <input required inputMode="tel" maxLength={30} value={form.phone} onChange={set("phone")} />
          </label>
          <label className="field">
            <span>Email *</span>
            <input required type="email" maxLength={160} value={form.email} onChange={set("email")} />
          </label>
          <label className="field form-wide">
            <span>Describe your business (rooms, food, facilities)</span>
            <textarea rows={4} maxLength={1500} value={form.description} onChange={set("description")} />
          </label>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Sending..." : "Submit application"}
          </button>
          {notice ? <p className={`status-line form-wide ${notice.ok ? "" : "error"}`}>{notice.text}</p> : null}
        </form>
        <nav className="legal-links" aria-label="Related">
          <Link to="/terms">Terms &amp; Conditions</Link>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/contact">Contact us</Link>
        </nav>
      </article>
    </main>
  );
}
