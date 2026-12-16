# Qrora

**QR codes that tell you who scanned.** Turn any link into a short link and a styled QR code, then see how many people scanned it, from where, and on what device. Change the destination later without reprinting the code.

**Live demo:** [qrora.vercel.app](https://qrora.vercel.app/)  ·  **Code:** [github.com/gunj89/qrora](https://github.com/gunj89/qrora)


---

## Features

**For everyone (no account)**
- Paste a link and get a QR code that opens it directly.
- Download it as a PNG. Nothing is saved and nothing is tracked.

**For signed-in users**
- **Tracked short links.** Every link gets its own 7-character short address, so each poster, flyer or post can be measured separately.
- **Scan analytics.** Scans per day (7, 30 or 90 days), plus breakdowns by country, device, browser and referrer, and a table of recent scans.
- **Edit after printing.** Change the destination in the dashboard and the printed QR code keeps working.
- **On/off switch.** Turn a link off without deleting it.
- **Custom QR design.** Square, rounded or dot styles, custom colours, an optional centre logo, a low-contrast warning, and PNG and SVG export.
- **Privacy-minded tracking.** Raw IP addresses are never stored. A hash that changes every day stands in for the visitor, so nobody can be followed across days.

## Tech stack

| Area | Technology |
| --- | --- |
| Front end | Vite, vanilla JavaScript (ES modules), HTML, CSS |
| Auth and data | Appwrite (email/password login, Databases with per-user permissions) |
| Redirect and tracking | Vercel serverless function (`api/go.js`) |
| QR rendering | `qrcode-generator` with a custom canvas and SVG renderer |
| Hosting | Vercel |

## How tracking works

The QR code holds `https://your-domain/abc1234?q=1`, not the real destination.

1. Someone scans the code and Vercel rewrites `/abc1234` to `api/go.js`.
2. The function looks the code up in Appwrite (with a short in-memory cache for busy codes).
3. It writes one row to `clicks`: country, device, OS, browser, referrer and the daily-rotating visitor hash. Known bots are skipped.
4. It answers with a **302** redirect to the destination.

`?q=1` marks a scan from the QR code. The plain short link counts as a link click.

## Project structure

```
index.html / login.html / app.html   landing page, sign in, dashboard
src/js/landing.js                    landing page and no-sign-in QR generator
src/js/login.js                      sign in and sign up
src/js/dashboard.js                  links list, new link, analytics
src/js/designer.js, src/lib/qr.js    QR styling and drawing
src/css/main.css                     all styling (white, black and dark red theme)
api/go.js                            GET /abc1234 -> log the scan -> 302 to the destination
vercel.json                          rewrites /:code (7 chars) to api/go.js
scripts/setup-appwrite.mjs           creates the database and tables for you
```

## Technical highlights

- **Serverless redirect with analytics.** One Vercel function handles lookup, scan logging and the 302 redirect, with a short in-memory cache so busy QR codes don't hit the database on every scan.
- **Privacy by design.** No raw IPs are stored. Visitors are identified by a salted hash that rotates daily, and known bots are filtered out of the counts.
- **Per-user data security.** Appwrite permissions make sure each user can only read and manage their own links and scan data.
- **Custom QR engine.** A hand-built canvas and SVG renderer adds dot styles, colours and a centre logo (with higher error correction) on top of a QR data library.
- **No framework.** The whole front end is vanilla JavaScript with Vite, including the SVG analytics charts.

## Roadmap

- Email verification and password reset
- Plans and usage limits
- Custom domains per user
- Abuse controls (rate limits, URL checks)
- Daily scan counters for very busy codes