# Qrora

Short links and QR codes with scan analytics. Vite + vanilla JS on the front end, Appwrite for login and data, one Vercel serverless function for the tracked redirect.

```
index.html / login.html / app.html   landing, sign in, dashboard
src/js/dashboard.js                  links list, new link, analytics
src/js/designer.js, src/lib/qr.js    QR styling and drawing
api/go.js                            GET /abc1234 -> log the scan -> 302 to the destination
vercel.json                          rewrites /:code (7 chars) to api/go.js
scripts/setup-appwrite.mjs           creates the database and tables for you
```

## How tracking works
The QR code holds `https://your-domain/abc1234?q=1`, not the real destination. When it is scanned, `api/go.js` looks the code up in Appwrite, writes one row to `clicks` (country, device, browser, referrer, a daily-rotating visitor hash, no raw IP), and answers with a **302** redirect. `?q=1` marks a scan from the QR code; the plain short link counts as a link click. Editing the destination in the dashboard changes where already-printed codes go.

## Setup (about 15 minutes)

### 1. Appwrite
1. Create a project at cloud.appwrite.io. Copy the **Project ID**.
2. Project > Overview > Platforms > **Add platform > Web**. Add `localhost` and your Vercel/production hostname. Without this, login fails with a CORS error.
3. Auth > Settings: make sure Email/Password is on.
4. Project > Overview > API keys, create two keys:
   - **Setup key** (temporary), scopes: `databases.read/write`, `tables.read/write`, `columns.read/write`, `indexes.read/write`
   - **Runtime key**, scopes: `rows.read`, `rows.write`

### 2. Local
```bash
npm install
cp .env.example .env.local     # fill in endpoint, project id, APPWRITE_SETUP_KEY
npm run setup:appwrite         # creates database "qrora" with tables "links" and "clicks"
npm run dev                    # front end on http://localhost:5173
```
Delete the setup key in Appwrite after the script finishes.

`npm run dev` serves the pages but not `api/go.js`. To test the redirect locally, use `npx vercel dev` instead.

### 3. Vercel
1. Push the project to GitHub and import it in Vercel (framework preset: Vite).
2. Environment variables: `VITE_APPWRITE_ENDPOINT`, `VITE_APPWRITE_PROJECT_ID`, `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY` (the runtime key), optionally `VISITOR_SALT` (any long random string) and `VITE_SHORT_BASE` (e.g. `https://qrora.link`).
3. Add your domain under Settings > Domains, then add it as a platform in Appwrite too.

## Things to know before real users scan
- **Vercel Hobby is for non-commercial use.** Move to Pro before this becomes a paid product.
- **Appwrite Cloud free projects can pause after a period of inactivity.** A paused project means QR codes stop redirecting. Check current policy and plan to upgrade before handing out links to customers.
- Every scan is one database write. Fine for starting; for very busy codes, aggregate into daily counters.
- "Daily uniques" counts distinct visitor hashes per day. The hash rotates daily, so nobody is tracked across days.
- Anyone logged in can create links to any URL. Before opening signups publicly, add abuse controls (rate limits, URL checks, a way to disable bad links), because short-link services get used for phishing.
- Deleting a link leaves its old click rows behind (invisible to the dashboard). Clean up with a scheduled Appwrite function if it matters.
- Not included yet: email verification, password reset, plans/limits, custom domains per user.
