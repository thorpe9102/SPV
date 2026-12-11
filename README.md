# SPV cost & carry calculator

A free calculator for first-time angel syndicate leads and emerging fund managers. It estimates what an SPV costs, what it costs each investor, the lead's carry at an illustrative exit, a rough timeline and a document checklist. A short summary shows straight away. The full breakdown and PDF unlock after a short lead form, and each lead is saved to Supabase.

Built by Archie Thorpe as a concept. All figures are placeholders, not any provider's real pricing.

## How it fits together

```
index.html, styles.css   The page (plain HTML/CSS, no framework, no build step)
js/config.js             ALL fee and timeline assumptions, UK and US  <- edit this
js/calculator.js         The maths (pure functions, unit-tested)
js/app.js                Page behaviour: summary, lead form, UTM capture, breakdown
js/pdf.js                Builds the PDF download
vendor/jspdf.umd.min.js  jsPDF 3.0.4, the only third-party code (MIT licence)
api/lead.js              Vercel serverless function: checks the form, saves to Supabase
supabase/schema.sql      Table, security rules and reporting views
scripts/dev-server.js    Local server for testing (npm run dev)
tests/                   Unit tests (npm test)
```

The browser never talks to Supabase directly. The form posts to `/api/lead`, which holds the Supabase secret key on the server and inserts the row.

## 1. Set up Supabase (about 5 minutes)

1. Sign up at [supabase.com](https://supabase.com) and click **New project**. Choose a name and a database password (save it somewhere safe). Pick the **London (eu-west-2)** region so UK leads' data stays in the UK.
2. When the project is ready, open **SQL Editor → New query**. Paste in the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates the `leads` table, locks it so the public can't read or write it, and adds three reporting views. It's safe to run again.
3. Collect two values:
   - **Project URL**: click **Connect** at the top of the dashboard, or go to **Project Settings → Data API**. It looks like `https://abcdefgh.supabase.co`.
   - **Secret key**: go to **Project Settings → API Keys** and create or copy a **secret key** (`sb_secret_...`). If your project only shows legacy keys, use the `service_role` key instead. Both work.

   ⚠️ The secret key can do anything to your database. Only put it in `.env.local` and in Vercel's environment variables. Never put it in the page code or commit it to GitHub.

## 2. Run it locally

You need [Node.js](https://nodejs.org) 18 or newer. There's nothing to install.

```bash
npm test
```

```bash
npm run dev
```

Then open http://localhost:3000.

Without keys, the dev server runs in **mock mode**: leads are checked and printed in the terminal, not saved. To save to your real Supabase table, copy `.env.example` to `.env.local` and fill in the two values:

```
SUPABASE_URL=https://abcdefgh.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
```

Restart `npm run dev`, submit the form, and the row will appear in Supabase under **Table Editor → leads**.

## 3. Deploy to Vercel

**Option A: through GitHub (recommended)**
1. Put this folder in a new GitHub repository. `.gitignore` already keeps `.env.local` out.
2. In [vercel.com](https://vercel.com) click **Add New → Project** and import the repo. Leave the framework preset as **Other**, with no build command. Vercel serves the static files and picks up `api/lead.js` automatically.
3. Before deploying, open **Environment Variables** and add `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, with the same values as above.
4. Click **Deploy**. If you add or change the variables later, redeploy so they take effect.

**Option B: from your terminal**

```bash
npx vercel
```

Then add the two variables in the Vercel dashboard (Project → Settings → Environment Variables) and run `npx vercel --prod`.

## 4. Track where leads come from (UTM links)

Share links with UTM tags, for example:

```
https://your-app.vercel.app/?utm_source=linkedin&utm_medium=social&utm_campaign=launch
https://your-app.vercel.app/?utm_source=newsletter&utm_medium=email&utm_campaign=dec
```

The page reads `utm_source`, `utm_medium` and `utm_campaign` when it loads and saves them with the lead. Leads with no tags show as `(none)`.

## 5. See your leads (admin view)

In Supabase, open **Table Editor**. You'll see the `leads` table and three ready-made views:

| View | Shows |
|---|---|
| `leads_by_role` | lead count per role |
| `leads_by_deal_timing` | lead count per "next deal" answer, soonest first |
| `leads_by_utm_source` | lead count per source / medium / campaign |

Or run queries in **SQL Editor**:

```sql
-- Everything at once
select * from leads_by_role;
select * from leads_by_deal_timing;
select * from leads_by_utm_source;

-- Hottest leads: deal within 3 months, newest first
select created_at, name, email, role, deal_timing, amount_raised, currency, utm_source
from leads
where deal_timing in ('lt_1m', '1_3m')
order by created_at desc;

-- Leads per week
select date_trunc('week', created_at) as week, count(*) from leads group by 1 order by 1 desc;
```

To export, use the **Export → CSV** button in Table Editor.

## 6. Change the assumptions

Every fee, the holding period, the exchange rate, the timeline steps and the document checklists live in [`js/config.js`](js/config.js). Each figure is marked `PLACEHOLDER – VERIFY`. Edit the numbers or add and remove line items, and the page, the breakdown and the PDF all update. Run `npm test` afterwards to check nothing broke.

How the maths works:
- SPV costs (set-up, annual costs × holding period, per-investor costs) and any upfront fee come out of the amount raised. The rest is invested.
- Exit proceeds = amount invested × exit multiple.
- Carry is a share of the profit after investors get their full commitment back. There's no hurdle rate, and no carry if there's no profit.
- Investors are assumed to commit equal amounts.

## Before going live: checklist

- [ ] Replace `CONTACT_EMAIL` in `js/config.js` (shown in the privacy note) with a real address.
- [ ] Check every `PLACEHOLDER – VERIFY` figure, or leave them clearly labelled as illustrative.
- [ ] Consider a short privacy notice page covering what you collect, why, how long you keep it and how to delete it, and link to it from the privacy line.
- [ ] Submit a test lead on the live site and check it appears in Supabase.

## Privacy (UK GDPR) notes

- The consent box is never pre-ticked. The form can't be submitted without it, and the database rejects rows where consent isn't true.
- The exact consent wording is stored with each lead (`consent_text`).
- To delete someone's data on request:
  ```sql
  delete from leads where email = 'person@example.com';
  ```
- A hidden "honeypot" field quietly drops most bot submissions.

## Troubleshooting

- **"Could not save your details"** with `permission denied for table leads` in the server logs: the secret key hasn't been given access to the table. Re-run all of `supabase/schema.sql` in the SQL Editor. It includes the `grant ... to service_role` lines that newer Supabase projects need.
- **Nothing saves locally:** check `.env.local` has no stray `/` or spaces in the URL (it should be exactly `https://<id>.supabase.co`), then restart `npm run dev`.

## Known limits (deliberate, to keep it simple)

- The full breakdown is locked in the browser only, so a technical user could reveal it with dev tools. That's fine for a lead magnet.
- Once someone submits the form, the breakdown stays unlocked on that device (saved in the browser's local storage).
- There's no email sending. The PDF downloads in the browser.
