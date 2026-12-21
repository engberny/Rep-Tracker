# Data pipeline

Python importers that load public data into the Supabase database. Each
importer is an upsert, so it is safe to run again at any time. Every run is
recorded in the `import_runs` table.

## Run locally

```bash
cd pipeline
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres  # local Supabase
python -m rep_tracker_pipeline legislators
```

For the hosted database, use the session pooler connection string from
Supabase (Project Settings > Database). GitHub Actions runs the importers
daily from `.github/workflows/import-data.yml` once the `DATABASE_URL`
secret is set.

## Importers

| Name | Source | Loads |
| --- | --- | --- |
| `legislators` | [unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators) | Current members of Congress, the President and Vice President, their ids, contacts, terms and House districts |

## Planned importers

These follow the step 1 data plan, in roughly this order:

1. `zip_districts`: Census ZCTA to congressional district relationship file, for the ZIP lookup.
2. `congress_bills`: Congress.gov API bills, sponsors, cosponsors, actions, subjects, committees (needs a free API key).
3. `house_votes` and `senate_votes`: Congress.gov House vote endpoints and Senate.gov roll call XML.
4. `voteview`: DW-NOMINATE scores and older votes.
5. `openfec`: finance totals, top contributors and outside spending (needs a free api.data.gov key).

Add each one as a module in `rep_tracker_pipeline/importers/`, register it in
`__main__.py`, and add a job to the import workflow. A future scraper for
data with no API lives here too.
