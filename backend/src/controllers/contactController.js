import Contact from "../models/Contact.js";
import { getAdminEmail } from "../utils/messaging.js";
import { notify } from "../utils/notify.js";

const clean = (value, max) => String(value ?? "").trim().slice(0, max);

/** Public contact form: saved for the admin and emailed to the team, with the sender as Reply-To. */
export async function submitContact(req, res) {
  const name = clean(req.body?.name, 100);
  const email = clean(req.body?.email, 160);
  const phone = clean(req.body?.phone, 30);
  const message = clean(req.body?.message, 2000);

  if (!name || !email || !message) {
    return res.status(400).json({ message: "Name, email and message are required." });
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }

  const contact = await Contact.create({ name, email, phone, message });

  await notify({
    audience: "admin",
    event: "contact_form",
    email: getAdminEmail(),
    replyTo: email,
    subject: `New message from ${name}`,
    body: `Someone wrote to you from the website.\nName: ${name}\nEmail: ${email}\nPhone: ${phone || "not given"}\nMessage: ${message.replace(/\n+/g, " ")}\nReply to this email to answer them directly.`
  });

  res.status(201).json({ success: true, message: "Thanks! We have received your message and will reply by email.", id: contact._id });
}
