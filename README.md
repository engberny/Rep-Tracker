# Rep Tracker

Research elected officials: how they vote, what they sponsor, and who funds
their campaigns. Starts with federal officials; built to add state and local
government later.

- Anyone can research without an account.
- Optional accounts (email sign-in link) let people follow officials and save
  their districts.
- Finding your officials starts from the ZIP code where you vote. An exact
  address is optional, is only sent to the Census Bureau's geocoder, and is
  never stored or logged.

## Stack

| Part | Choice |
| --- | --- |
| Web app | Next.js 16 (App Router, Cache Components) + Tailwind, deployed on Vercel |
| Database and accounts | Supabase (Postgres + Auth), free tier |
| Data import | Python importers in `pipeline/`, run daily by GitHub Actions |

```
src/app/            pages and API routes
src/lib/data.ts     all public data queries
src/lib/supabase/   Supabase clients (public, signed-in user, browser, proxy)
supabase/           database migrations, seed data and local config
pipeline/           Python importers
docs/database.md    schema walkthrough
```

## Run it locally

You need Node 22+, Docker (for the local Supabase stack) and Python 3.12+.

```bash
npm install
npm run db:start            # starts Postgres + Auth in Docker, applies migrations and seed
cp .env.example .env.local  # then paste the URL and publishable key printed by db:start
npm run dev                 # http://localhost:3000
```

Load officials into the local database:

```bash
cd pipeline
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres python -m rep_tracker_pipeline legislators
```

Sign-in emails sent locally show up in Mailpit at http://127.0.0.1:54324.

## Deploy (all free tiers)

1. **Supabase:** create a project. Then link and push the schema:
   `npx supabase link --project-ref <ref>` and `npx supabase db push`.
   Run `supabase/seed.sql` once in the SQL editor.
2. **Auth settings:** in Supabase, Authentication > URL Configuration, set the
   Site URL to your Vercel URL and add `https://<your-domain>/**` to the
   redirect URLs.
3. **Vercel:** import the GitHub repo and set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. **GitHub Actions:** add a `DATABASE_URL` repository secret (Supabase
   session pooler connection string). The daily import then fills the
   database, and its activity keeps the free project from pausing.

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` / `npm run typecheck` | Checks run in CI |
| `npm run db:start` | Start local Supabase |
| `npm run db:reset` | Rebuild the local database from migrations and seed |
| `npm run db:types` | Generate TypeScript types from the local database |
