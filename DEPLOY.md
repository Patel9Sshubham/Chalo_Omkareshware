# Deploying Chalo Omkareshwar (Coolify or any Docker host)

The stack is four containers, defined in `docker-compose.yml`:

| Service         | What it is                                   | Public? |
|-----------------|----------------------------------------------|---------|
| `web`           | User website (static build served by nginx)  | **Yes**: main domain |
| `admin_web`     | Admin website (static build served by nginx) | **Yes**: admin domain |
| `backend`       | User API (Node)                              | No, reached through `web` at `/api` |
| `admin_backend` | Admin API (Node)                             | No, reached through `admin_web` at `/api` |

MongoDB is **not** in the stack. Use a managed MongoDB (Atlas) with backups.

## 1. Before you deploy

1. **Production database.** Create a new MongoDB Atlas cluster for the client (a paid tier, e.g. M10, so continuous backups are included). Create a database user, allow your server's IP in Network Access, copy the connection string.
2. **Domains.** One for the website (`chaloomkareshwar.in`) and one for admin (`admin.chaloomkareshwar.in`). Point both A records at the server.
3. **Email.** In Resend: Domains > Add domain, add the DNS records it shows (SPF, DKIM, MX) at your domain provider, wait for "Verified". Create an API key with *Sending access*. Use an address on that domain as `EMAIL_FROM`.
4. **Fill in the environment** from `.env.production.example`.
5. **Review the policy pages** (`Frontend/src/LegalPages.jsx`) with a lawyer. They describe what the platform really does, but they are not legal advice.

## 2. Deploy on Coolify

1. New Resource > **Docker Compose** > point at this repository (or upload the folder), compose file `docker-compose.yml`.
2. Paste the environment variables from `.env.production.example`.
3. Set domains: service `web` -> `https://chaloomkareshwar.in` (port 80), service `admin_web` -> `https://admin.chaloomkareshwar.in` (port 80). Coolify issues HTTPS certificates automatically. **HTTPS is required**: browsers only allow location sharing on HTTPS, and live tracking depends on it.
4. Deploy. First start creates the admin user and the default pricing. No demo data is created (`SEED_DEMO_DATA=false`).
5. Check: `https://chaloomkareshwar.in/api/health` and `https://admin.chaloomkareshwar.in/api/health` both return `{"ok":true,...,"database":"up"}`.

Without Coolify: `docker compose up -d --build` (put the variables in a `.env` file beside the compose file) and put any HTTPS reverse proxy (Caddy, Traefik, nginx) in front of ports 80 of `web` and `admin_web`.

## 3. First-day checklist

- [ ] Log in to the admin site, **change the admin password** (Settings).
- [ ] Admin > Settings: upload the real **QR code**, UPI ID and business name, switch it on.
- [ ] Admin > Settings or Message Outbox: **Send test email** to yourself and confirm it arrives (and Reply works).
- [ ] Add real listings (Listings), real photos, and for places riders use as pickup, set **Latitude/Longitude** (helps driver matching).
- [ ] Register your first drivers; they upload documents, you review them in Drivers.
- [ ] Book a ride end to end on a phone: driver goes online, accepts, rider sees the map.
- [ ] Set `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `BUSINESS_ADDRESS`, `GRIEVANCE_OFFICER_*` so the footer and policy pages show real contact details.

## 4. Driver matching (how rides are assigned)

- A driver must press **Go online** (location permission required). While online their phone reports its position about every 15 seconds. No fresh position (10 minutes) = treated as offline.
- A new ride goes to **one driver at a time, nearest first, never beyond `DISPATCH_MAX_KM` (10 km)**. Only online, approved drivers of the right vehicle type who are not already on a ride are considered.
- If the driver rejects, or does not answer in `DISPATCH_OFFER_SECONDS`, the ride moves to the next nearest driver.
- If nobody is available, the admin is emailed and the ride retries every 30 seconds. After `DISPATCH_EXPIRE_MINUTES` it is cancelled and the rider is told.
- The pickup position comes from the rider's GPS, else a listing with coordinates, else an OpenStreetMap lookup. If it cannot be placed on the map, the best-rated online driver is asked instead.
- The rider never sees the offered driver until that driver accepts.

## 5. Monitoring and alerts

- **Health:** `/api/health` on both domains returns 503 when the database is unreachable. Add both URLs to an uptime monitor (UptimeRobot, Better Stack: free tiers are enough) and alert your phone/email. Docker also uses it for container health checks and restarts.
- **Server errors:** any 5xx, crash or unhandled error emails `ADMIN_ALERT_EMAIL` (same error at most once per 10 minutes, max 20 per hour).
- **Message Outbox** (Admin) lists every email that was sent or failed, with the provider id.
- **No driver found** alerts arrive by email and in Admin notifications.
- Logs: Coolify > each service > Logs.

## 6. Backups

Atlas M10+ keeps continuous backups: turn them on and test a restore once. In addition, this repository has an off-site export you can schedule:

```bash
cd admin_backend
npm run backup -- --out /backups --keep 30      # writes /backups/<timestamp>/*.jsonl.gz
npm run restore -- /backups/<timestamp>          # dry run
npm run restore -- /backups/<timestamp> --confirm
```

In Coolify add a **Scheduled Task** on `admin_backend` running `npm run backup -- --out /backups --keep 30` daily, with a persistent volume mounted at `/backups`, and copy that folder somewhere else (object storage or another machine) regularly. A backup that lives only on the same server is not a backup.

To move the existing test data into the new production database: put the new cluster's URI in `MONGO_URI`, then `npm run restore -- <folder> --confirm`. (A full export of the test cluster was saved on the developer's PC at `C:\Chalo_Omkareshware_backup`.) Do not restore the demo listings/reviews into production.

## 7. Security notes

- Passwords are hashed; five wrong sign-ins lock an account for 15 minutes; sign-in and public forms are rate-limited per IP.
- The API refuses to start in production with a weak `JWT_SECRET` or a localhost database.
- Driver documents (licence, RC, photo) are stored privately: they are never served on the public media URL and only a signed-in admin can open them.
- Security headers and a Content-Security-Policy are set by nginx; the APIs also use `helmet`.
- If a secret is ever pasted into a chat or committed, rotate it (Resend key, database password, `JWT_SECRET`).

## 8. Known limits (be honest with the client)

- Online payment through a gateway is **not live** ("Coming soon" is shown). Customers pay cash or by QR; QR payments are confirmed by hand (customer enters the UTR, admin/driver confirms).
- WhatsApp/SMS are not connected; customers and staff get **email** only.
- The hero video is large (about 58 MB). Compress it (for example to 8-10 MB) before launch for faster loading on mobile data.
- Driver matching uses straight-line distance, not road distance.
- There are no automated unit tests yet; the flows were verified with scripted end-to-end checks and manual runs.
