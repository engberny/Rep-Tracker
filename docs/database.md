# Database design

The schema lives in `supabase/migrations/`. Reference data (the federal
government, states, Senate seats, data sources) is in `supabase/seed.sql`.
Everything else is loaded by the importers in `pipeline/`.

## Principles

- **Level-agnostic.** Nothing is named after Congress. A city council, a
  state senate and the U.S. House are all rows in the same tables, told apart
  by `jurisdictions.level` and `bodies.classification`. Adding state and
  local data means new rows and new importers, not new tables.
- **Stable external ids.** `person_identifiers` maps each person to every
  source's id (bioguide, FEC, ICPSR, Open States...). Importers match on
  these, so the same person is never created twice.
- **Public read, pipeline write.** Every public table has row level security
  with a read-only policy for everyone. Only the service role (the pipeline)
  can write.
- **No addresses.** User tables hold follows and district ids only.
- **Fits the free tier (500 MB).** Campaign finance is stored as totals per
  cycle and aggregated contributor totals, not every itemized receipt.

## Tables

```
jurisdictions ─┬─ districts ── zip_districts
               ├─ bodies ── committees ── committee_memberships
               ├─ offices ── terms ── people ─┬─ person_identifiers
               │                              └─ person_contacts
               ├─ legislative_sessions
               ├─ bills ─┬─ bill_sponsorships
               │         ├─ bill_actions
               │         └─ bill_subjects ── subjects
               └─ vote_events ── votes
finance_committees ─┬─ finance_summaries
                    ├─ contribution_totals ── contributors
                    └─ outside_spending
follows, saved_districts (per user)   data_sources ── import_runs
```

### Geography and government

| Table | What it holds |
| --- | --- |
| `jurisdictions` | A government: the U.S., a state, county, city or school district. `parent_id` nests them. |
| `districts` | An area that elects someone. `geoid` joins to Census files. `valid_from` / `valid_to` keep old maps after redistricting. U.S. House districts belong to the federal jurisdiction and carry a `state_code`. |
| `zip_districts` | ZIP code (Census ZCTA) to district crosswalk, with the share of the ZIP's population in each district. Powers the default lookup without calling any third party. |
| `bodies` | A chamber, council, board or executive branch. |
| `offices` | A seat: body + district + title. Senate seats are told apart by `seat_label` (class). An office with no district covers its whole jurisdiction (President, a governor). |
| `terms` | Who held which office, when, for which party. |

### Legislation and votes

| Table | What it holds |
| --- | --- |
| `legislative_sessions` | A Congress (`119`) and its yearly sessions (`119-1`). Bills belong to the Congress; roll call numbers restart each session, so votes belong to the yearly session. |
| `bills` | One bill or resolution. `search` is a generated full-text column used by site search. |
| `bill_sponsorships`, `bill_actions`, `subjects`, `bill_subjects` | Sponsors and cosponsors, the action timeline, and subject tags. |
| `committees`, `committee_memberships` | Committees and subcommittees, and who sits on them each session. |
| `vote_events` | One roll call, optionally linked to a bill. |
| `votes` | How each member voted on each roll call. |
| `ideology_scores` | DW-NOMINATE or other scores per member per Congress. |

### Campaign finance

| Table | What it holds |
| --- | --- |
| `finance_committees` | Campaign committees, PACs and party committees, linked to a person when they are a candidate committee. |
| `finance_summaries` | Raised, spent, cash on hand and source breakdowns per candidate or committee per cycle. |
| `contributors` | Donors (people, companies, PACs), de-duplicated on a normalized name. |
| `contribution_totals` | Total given by one contributor to one committee per cycle. |
| `outside_spending` | Independent expenditures for or against a candidate. |

FEC rules forbid using individual contributor details for soliciting or
commercial purposes. Displaying them for research is allowed; do not export
them for marketing.

### Users

| Table | What it holds |
| --- | --- |
| `follows` | One row per thing a user follows. Today: officials, bills or committees, one nullable column each. To make something else followable, add a column, extend the check constraint and add a partial unique index. |
| `saved_districts` | District ids a signed-in user chose to save. |

### App helpers

- `current_officeholders` (view): everyone in office today with their office,
  body, district and party.
- `officials_for_districts(district_ids)`: everyone who represents those
  districts, including statewide and nationwide offices.
- `districts_for_zip(zip)`: districts overlapping a ZIP code, largest share
  first.

## Changing the schema

Create a new migration (`npx supabase migration new <name>`), never edit one
that has already run on the hosted database. Test it with
`npm run db:reset`, then push with `npx supabase db push`.
