# Ledger

A dark, responsive personal finance dashboard for tracking income, expenses, savings goals and monthly reports. It now signs in with **email/password** and stores data in **Supabase** (Postgres + Auth), so the same account can be used on more than one device.

There is no build step: the app is static HTML/CSS/JavaScript and loads Supabase from a CDN. It needs an internet connection for Supabase and the CDN; voice input additionally needs a microphone and a browser that supports speech recognition (Chrome/Edge recommended), and works best on `localhost` or HTTPS.

## Run it

Serve the folder over HTTP (do not open `index.html` with `file://` — auth redirects and microphone access are less reliable):

```bash
cd /Users/fazalulla/Desktop/projects/dashboard
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static file server works.

## One-time Supabase setup

1. Create a Supabase project and run `supabase-schema.sql` in the SQL editor. This creates `public.transactions` and `public.user_settings` with Row Level Security enabled.
2. In **Authentication → Providers**, keep Email enabled. In **Authentication → URL Configuration**, set Site URL to `http://localhost:8000` and add redirect URLs including `http://localhost:8000/**` and `http://127.0.0.1:8000/**`. When you deploy, add the Netlify URL too.
3. Create and confirm a user in **Authentication → Users** (the app is sign-in only; there is no sign-up form).
4. Put the project URL and **publishable key** into `supabase-config.js`:

```js
window.SUPABASE_URL = 'https://your-project.supabase.co';
window.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_...';
```

The publishable key is designed for browser use with Row Level Security. **Never** put the secret/service_role key in this file or in the app.

## Quick start

1. Open <http://localhost:8000> and sign in with your email and password.
2. Click **Add transaction**, choose **Expense** or **Income**, then set the date, amount, category and an optional note. Or click **Voice input** and speak the details.
3. Use the month arrows to move between months. **Dashboard** and **Reports** follow the selected month; **Transactions** lists everything.

## What it does

**Sign in / account**
- Email/password sign-in and sign-out; the dashboard stays hidden until a session loads.
- Session persistence in the browser; data loads from Supabase after sign-in.

**Dashboard**
- Total balance (all time) with the change against the previous month
- Income, expenses and savings rate for the selected month, with month-over-month change
- Six-month cash-flow chart: stacked spending by category plus an income line
- Top-spending gauge and the top categories (click a row to filter transactions)
- Recent transactions with All / Income / Expenses filtering and edit/delete actions
- Savings goal progress and monthly budget progress, with shortcuts to Settings
- Quick-transfer shortcut (records as an expense)

**Voice input**
In the Add/Edit dialog, click **Voice input**, allow the microphone, and say something like "spent 250 rupees on groceries" or "income 50000 salary". Stop when you're done; the app fills the type, amount, date, category and note. It uses the browser's speech recognition, so it works best in Chrome or Edge and needs a microphone (and often a network connection). Audio isn't stored by the app; the browser/recognition service may process it. If the mic is blocked you'll see a clear error and can type the details instead. Voice input works best when the app is served over localhost or HTTPS.

**Transactions**
- Every income and expense, newest first or oldest/highest/lowest
- Search notes and categories, filter by type and category, clear filters
- Add, edit and delete entries, with summaries for the current filter
- Clicking a category in Dashboard or Reports jumps here with that category filtered

**Reports** (selected month)
- Income, expenses, net and savings rate, each compared with the previous month
- Expenses by category and income sources (click to filter)
- Highlights: biggest expense, largest income and best day
- Daily breakdown table with income, expenses, net and a grand total
- Export the current month as CSV

**Settings**
- Currency (INR by default; USD, EUR, GBP available)
- Monthly budget and savings goal (name, target, saved so far)
- Categories: add or remove; categories used by transactions cannot be deleted
- Export all transactions as CSV, clear all transactions, and JSON backup/export
- Import/restore is not enabled in this build (the control is marked “later”); JSON export is the backup path for now.

## Data and sync

Expenses and settings live in Supabase tables:

- `public.transactions` — one row per transaction, scoped by `user_id`
- `public.user_settings` — one row per user (currency, budget, goal, categories)

Row Level Security is enabled and policies restrict access to `auth.uid() = user_id`, so a signed-in user can only read and write their own rows. The app loads both tables after sign-in and writes changes back to Supabase. If a write fails, the app shows an error instead of silently falling back to the browser.

The app is no longer the source of truth in `localStorage`; the old `ledger.expenses.v1` / `ledger.settings.v1` keys are not used for normal operation. JSON export remains the manual backup. Cloud import/migration from old local data is a later step, as noted in the Settings screen.

CSV opens in Excel/Google Sheets. JSON includes settings and can be used as a backup.

If you had the earlier local-only version, its expenses/settings are still in that browser's local storage; a one-time migration/import is not wired up yet. Sign in with the Supabase account you want to use and start entering data there, or ask for the migration step later.

## Files

- `index.html` — page structure, auth screen, dialogs
- `styles.css` — dark visual design and responsive layout
- `app.js` — Supabase client, auth gate, data loading/writes, charts, reports, settings, export (no build step)
- `supabase-config.js` — project URL and publishable key for the browser (client-only; never the secret key)
- `supabase-schema.sql` — tables, indexes, trigger and RLS policies; run once in the Supabase SQL editor

## Deploy to Netlify later

The app is static, so Netlify can publish the folder directly (drag-and-drop or `netlify deploy`); there is no build command. After deploy:

1. Add the Netlify URL to Supabase **Authentication → URL Configuration** (Site URL and redirect URLs, e.g. `https://your-site.netlify.app/**`).
2. Sign out and sign in again so the session uses the new origin.
3. Keep `supabase-config.js` client-side with the publishable key only. If you use a different Supabase project, update the URL/key there.

Netlify's free subdomain is fine for testing; a custom domain can be added later.

## Security and privacy

- Financial data is sensitive: use HTTPS, a strong unique password, and 2FA where available.
- RLS is the access control layer; the publishable key is safe for the browser only when the policies are correct. Never expose the service_role/secret key.
- Do not store bank logins, full card numbers or other secrets in notes; record entries only.
- Voice audio is not stored by the app; the browser/recognition service may process it.
- Supabase free tiers can change or pause after inactivity; export a JSON backup periodically and check current quotas/terms.

## Troubleshooting

- **“Supabase could not load”** — check the internet/CDN, `supabase-config.js`, and the browser console.
- **“Incorrect email or password”** — check the email/password and that the account is confirmed in Supabase Auth.
- **App stays on the sign-in screen / data fails to load** — check the Supabase project URL/key, that the SQL was run, and the browser console; RLS misconfiguration can also cause a load error.
- **Voice input doesn't start** — serve over `localhost`/HTTPS, allow microphone permission, and use Chrome/Edge; `file://` is unreliable.
- **Data not visible on another device** — make sure both devices sign in to the same Supabase account and that the app is loading from Supabase (not a cached old build).