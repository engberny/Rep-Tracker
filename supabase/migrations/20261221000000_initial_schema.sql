-- Rep Tracker: initial schema
--
-- Design goals
--   * Federal data first, but every table is level-agnostic: state, county,
--     city and school-board data slot in by adding rows, not tables.
--   * Public research data is readable by everyone (anon and logged in).
--     Only the import pipeline (service role, which bypasses RLS) writes it.
--   * User data is limited to follows and saved districts. Street addresses
--     are never stored anywhere.
--
-- See docs/database.md for a walkthrough of each table.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Geography: who governs where
-- ---------------------------------------------------------------------------

-- A government with its own officials: the United States, a state, a county,
-- a city, a school district. Levels nest through parent_id.
create table public.jurisdictions (
  id          bigint generated always as identity primary key,
  ocd_id      text unique,             -- Open Civic Data id, e.g. ocd-division/country:us/state:ca
  name        text not null,
  level       text not null check (level in (
                'federal', 'state', 'county', 'municipal',
                'school_district', 'special_district', 'tribal')),
  parent_id   bigint references public.jurisdictions (id),
  state_code  char(2),                 -- USPS code; null for federal
  fips_code   text,                    -- Census FIPS code where one exists
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.jurisdictions (parent_id);
create index on public.jurisdictions (level, state_code);

-- An area that elects someone. jurisdiction_id is the government whose
-- offices use the district (U.S. House districts belong to the federal
-- jurisdiction even though they sit inside a state). valid_from / valid_to
-- keep old maps around after redistricting.
create table public.districts (
  id               bigint generated always as identity primary key,
  jurisdiction_id  bigint not null references public.jurisdictions (id),
  district_type    text not null check (district_type in (
                     'statewide', 'congressional', 'state_upper', 'state_lower',
                     'county', 'county_commission', 'municipal', 'ward',
                     'school', 'judicial', 'other')),
  state_code       char(2),
  code             text not null,     -- e.g. 'CA-12', 'AK-AL', 'CA' (statewide)
  name             text not null,     -- e.g. 'California''s 12th congressional district'
  ocd_id           text,
  geoid            text,              -- Census GEOID, e.g. '0612'; joins to Census lookup files
  valid_from       date,
  valid_to         date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique nulls not distinct (jurisdiction_id, district_type, code, valid_from)
);
create index on public.districts (state_code, district_type);
create index on public.districts (geoid);

-- ZIP code (Census ZCTA) to district crosswalk, loaded from the Census
-- relationship files. This is what lets the default lookup run entirely in
-- our own database without sending anything to a third party.
create table public.zip_districts (
  zcta              char(5) not null,
  district_id       bigint not null references public.districts (id) on delete cascade,
  population_share  numeric(6, 5),    -- share of the ZCTA's population inside the district, 0..1
  primary key (zcta, district_id)
);
create index on public.zip_districts (district_id);

-- ---------------------------------------------------------------------------
-- Government structure: bodies and offices
-- ---------------------------------------------------------------------------

-- A chamber, council, board, or executive branch.
create table public.bodies (
  id               bigint generated always as identity primary key,
  jurisdiction_id  bigint not null references public.jurisdictions (id),
  parent_id        bigint references public.bodies (id),
  name             text not null,     -- 'U.S. Senate'
  short_name       text,              -- 'Senate'
  classification   text not null check (classification in (
                     'upper', 'lower', 'unicameral', 'executive',
                     'judicial', 'council', 'board', 'commission', 'other')),
  website          text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (jurisdiction_id, name)
);

-- A seat someone can hold. Two Senate seats per state are told apart by
-- seat_label (the Senate class).
create table public.offices (
  id               bigint generated always as identity primary key,
  jurisdiction_id  bigint not null references public.jurisdictions (id),
  body_id          bigint references public.bodies (id),
  district_id      bigint references public.districts (id),  -- null = the whole jurisdiction
  title            text not null,     -- 'U.S. Senator', 'U.S. Representative', 'President'
  role             text not null default 'legislator' check (role in (
                     'legislator', 'executive', 'judicial', 'other')),
  seat_label       text,              -- 'Class I', 'Seat 3', etc.
  is_elected       boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique nulls not distinct (jurisdiction_id, body_id, district_id, title, seat_label)
);
create index on public.offices (district_id);
create index on public.offices (body_id);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

create table public.people (
  id           bigint generated always as identity primary key,
  full_name    text not null,
  first_name   text,
  middle_name  text,
  last_name    text,
  suffix       text,
  nickname     text,
  birth_date   date,
  gender       text,
  photo_url    text,
  biography    text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index people_full_name_trgm on public.people
  using gin (full_name extensions.gin_trgm_ops);
create index on public.people (last_name);

-- External ids are how every data source joins to the same person:
-- bioguide (Congress), fec (campaign finance, several per person),
-- govtrack, icpsr (Voteview), lis (Senate votes), openstates, wikidata...
create table public.person_identifiers (
  person_id  bigint not null references public.people (id) on delete cascade,
  scheme     text not null,
  value      text not null,
  primary key (scheme, value)
);
create index on public.person_identifiers (person_id);

-- Public office contact details and official social accounts.
create table public.person_contacts (
  id          bigint generated always as identity primary key,
  person_id   bigint not null references public.people (id) on delete cascade,
  kind        text not null check (kind in (
                'website', 'contact_form', 'phone', 'fax', 'office_address',
                'email', 'rss', 'twitter', 'facebook', 'youtube',
                'instagram', 'bluesky', 'mastodon', 'threads', 'other')),
  value       text not null,
  label       text,                   -- e.g. 'DC office'
  is_current  boolean not null default true,
  unique (person_id, kind, value)
);

-- Who held which office, when, and for which party.
create table public.terms (
  id          bigint generated always as identity primary key,
  person_id   bigint not null references public.people (id) on delete cascade,
  office_id   bigint not null references public.offices (id),
  party       text,
  start_date  date not null,
  end_date    date,                   -- scheduled or actual end; null = open-ended
  how         text check (how in (
                'elected', 'special_election', 'appointed', 'succeeded', 'other')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (person_id, office_id, start_date)
);
create index on public.terms (office_id, start_date desc);
create index on public.terms (person_id, start_date desc);

-- ---------------------------------------------------------------------------
-- Legislation
-- ---------------------------------------------------------------------------

-- A legislative period. For Congress: '119' is a Congress, with child
-- sessions '119-1' and '119-2'. Bills belong to the Congress; roll call
-- numbers restart every session, so votes belong to the child session.
create table public.legislative_sessions (
  id               bigint generated always as identity primary key,
  jurisdiction_id  bigint not null references public.jurisdictions (id),
  parent_id        bigint references public.legislative_sessions (id),
  identifier       text not null,
  name             text not null,     -- '119th Congress'
  classification   text not null default 'regular' check (classification in ('regular', 'special')),
  start_date       date,
  end_date         date,
  unique (jurisdiction_id, identifier)
);

create table public.committees (
  id           bigint generated always as identity primary key,
  body_id      bigint references public.bodies (id),          -- null for joint committees
  jurisdiction_id bigint not null references public.jurisdictions (id),
  parent_id    bigint references public.committees (id),     -- subcommittees
  code         text,                  -- e.g. 'HSAG' (Thomas id)
  name         text not null,
  website      text,
  unique nulls not distinct (jurisdiction_id, code, name)
);

create table public.committee_memberships (
  committee_id  bigint not null references public.committees (id) on delete cascade,
  person_id     bigint not null references public.people (id) on delete cascade,
  session_id    bigint not null references public.legislative_sessions (id),
  role          text,                 -- 'Chair', 'Ranking Member', 'Member'
  party_side    text check (party_side in ('majority', 'minority')),
  primary key (committee_id, person_id, session_id)
);
create index on public.committee_memberships (person_id);

create table public.bills (
  id                  bigint generated always as identity primary key,
  jurisdiction_id     bigint not null references public.jurisdictions (id),
  session_id          bigint not null references public.legislative_sessions (id),
  origin_body_id      bigint references public.bodies (id),
  bill_type           text not null,  -- 'hr', 's', 'hjres', ... (state types later)
  number              text not null,
  identifier          text not null,  -- display form, e.g. 'H.R. 1234'
  title               text not null,
  short_title         text,
  summary             text,
  policy_area         text,
  introduced_date     date,
  status              text,           -- normalized stage: 'introduced', 'passed_house', 'enacted', ...
  latest_action_date  date,
  latest_action_text  text,
  source_url          text,
  search              tsvector generated always as (
                        setweight(to_tsvector('english', coalesce(identifier, '')), 'A') ||
                        setweight(to_tsvector('english', coalesce(short_title, '')), 'A') ||
                        setweight(to_tsvector('english', coalesce(title, '')), 'B') ||
                        setweight(to_tsvector('english', coalesce(summary, '')), 'C')
                      ) stored,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (session_id, bill_type, number)
);
create index on public.bills using gin (search);
create index on public.bills (latest_action_date desc);
create index bills_title_trgm on public.bills using gin (title extensions.gin_trgm_ops);

create table public.bill_sponsorships (
  bill_id         bigint not null references public.bills (id) on delete cascade,
  person_id       bigint not null references public.people (id) on delete cascade,
  kind            text not null check (kind in ('sponsor', 'cosponsor')),
  is_original     boolean,            -- original cosponsor
  sponsored_date  date,
  withdrawn_date  date,
  primary key (bill_id, person_id)
);
create index on public.bill_sponsorships (person_id);

create table public.bill_actions (
  id           bigint generated always as identity primary key,
  bill_id      bigint not null references public.bills (id) on delete cascade,
  body_id      bigint references public.bodies (id),
  action_date  date not null,
  sequence     int not null default 0,
  action_type  text,
  description  text not null
);
create index on public.bill_actions (bill_id, action_date, sequence);

create table public.subjects (
  id    bigint generated always as identity primary key,
  name  text not null unique
);

create table public.bill_subjects (
  bill_id     bigint not null references public.bills (id) on delete cascade,
  subject_id  bigint not null references public.subjects (id) on delete cascade,
  primary key (bill_id, subject_id)
);
create index on public.bill_subjects (subject_id);

-- ---------------------------------------------------------------------------
-- Votes
-- ---------------------------------------------------------------------------

create table public.vote_events (
  id                bigint generated always as identity primary key,
  body_id           bigint not null references public.bodies (id),
  session_id        bigint not null references public.legislative_sessions (id),
  bill_id           bigint references public.bills (id) on delete set null,  -- null for nominations, procedural votes
  roll_number       int not null,
  vote_date         date not null,
  voted_at          timestamptz,
  question          text,             -- 'On Passage of the Bill'
  description       text,
  vote_type         text,             -- 'passage', 'amendment', 'cloture', 'nomination', ...
  required          text,             -- '1/2', '3/5', '2/3'
  result            text,             -- 'Passed', 'Failed', 'Agreed to'
  yes_count         int,
  no_count          int,
  present_count     int,
  not_voting_count  int,
  source_url        text,
  created_at        timestamptz not null default now(),
  unique (body_id, session_id, roll_number)
);
create index on public.vote_events (bill_id);
create index on public.vote_events (vote_date desc);

create table public.votes (
  vote_event_id  bigint not null references public.vote_events (id) on delete cascade,
  person_id      bigint not null references public.people (id) on delete cascade,
  option         text not null check (option in (
                   'yes', 'no', 'present', 'not_voting', 'paired_yes', 'paired_no', 'other')),
  party          text,                -- party at time of vote
  primary key (vote_event_id, person_id)
);
create index on public.votes (person_id, vote_event_id desc);

-- Left/right scores per member and Congress (Voteview DW-NOMINATE today;
-- other scoring systems can use the same table).
create table public.ideology_scores (
  person_id   bigint not null references public.people (id) on delete cascade,
  source      text not null,          -- 'voteview_dwnominate'
  session_id  bigint not null references public.legislative_sessions (id),
  body_id     bigint references public.bodies (id),
  dim1        numeric(6, 3),
  dim2        numeric(6, 3),
  primary key (person_id, source, session_id)
);

-- ---------------------------------------------------------------------------
-- Campaign finance
-- ---------------------------------------------------------------------------
-- The free Supabase database is 500 MB, so we keep summaries and top
-- contributors rather than every itemized receipt.

-- Campaign committees, PACs, party committees (FEC now, state agencies later).
create table public.finance_committees (
  id                bigint generated always as identity primary key,
  jurisdiction_id   bigint not null references public.jurisdictions (id),
  source            text not null default 'fec',
  external_id       text not null,     -- 'C00123456'
  name              text not null,
  committee_type    text,              -- FEC type code or description
  designation       text,              -- principal campaign, leadership PAC, ...
  party             text,
  person_id         bigint references public.people (id) on delete set null,  -- the candidate, if any
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (source, external_id)
);
create index on public.finance_committees (person_id);

-- Totals for a candidate or committee over an election cycle.
create table public.finance_summaries (
  id                        bigint generated always as identity primary key,
  person_id                 bigint references public.people (id) on delete cascade,
  committee_id              bigint references public.finance_committees (id) on delete cascade,
  cycle                     int not null,      -- election year, e.g. 2026
  source                    text not null default 'fec',
  office_sought             text,
  receipts                  numeric(14, 2),
  disbursements             numeric(14, 2),
  cash_on_hand              numeric(14, 2),
  debts                     numeric(14, 2),
  individual_itemized       numeric(14, 2),
  individual_unitemized     numeric(14, 2),
  pac_contributions         numeric(14, 2),   -- from other committees
  party_contributions       numeric(14, 2),
  candidate_contributions   numeric(14, 2),   -- self-funding, including loans
  coverage_start            date,
  coverage_end              date,
  updated_at                timestamptz not null default now(),
  check (person_id is not null or committee_id is not null),
  unique nulls not distinct (person_id, committee_id, cycle, source)
);
create index on public.finance_summaries (committee_id);

-- A donor: a person, company, PAC, or party committee.
create table public.contributors (
  id                bigint generated always as identity primary key,
  name              text not null,
  normalized_name   text not null,     -- upper-cased, punctuation stripped, for de-duping
  contributor_type  text not null default 'unknown' check (contributor_type in (
                      'individual', 'organization', 'pac', 'party', 'candidate', 'unknown')),
  employer          text,
  occupation        text,
  state_code        char(2),
  committee_id      bigint references public.finance_committees (id) on delete set null,  -- when the donor is itself a committee
  industry_code     text,              -- reserved for a future industry classification
  unique nulls not distinct (normalized_name, contributor_type, employer, state_code)
);
create index contributors_name_trgm on public.contributors
  using gin (name extensions.gin_trgm_ops);

-- Aggregated giving from one contributor to one recipient committee per cycle.
create table public.contribution_totals (
  recipient_committee_id  bigint not null references public.finance_committees (id) on delete cascade,
  contributor_id          bigint not null references public.contributors (id) on delete cascade,
  cycle                   int not null,
  total_amount            numeric(14, 2) not null,
  contribution_count      int,
  source                  text not null default 'fec',
  primary key (recipient_committee_id, contributor_id, cycle)
);
create index on public.contribution_totals (contributor_id);
create index on public.contribution_totals (recipient_committee_id, cycle, total_amount desc);

-- Outside spending (independent expenditures) for or against a candidate.
create table public.outside_spending (
  spender_committee_id  bigint not null references public.finance_committees (id) on delete cascade,
  person_id             bigint not null references public.people (id) on delete cascade,
  cycle                 int not null,
  support_oppose        char(1) not null check (support_oppose in ('S', 'O')),
  total_amount          numeric(14, 2) not null,
  source                text not null default 'fec',
  primary key (spender_committee_id, person_id, cycle, support_oppose)
);
create index on public.outside_spending (person_id, cycle);

-- ---------------------------------------------------------------------------
-- Provenance
-- ---------------------------------------------------------------------------

create table public.data_sources (
  id           bigint generated always as identity primary key,
  key          text not null unique,   -- 'congress_legislators', 'congress_gov', 'openfec', ...
  name         text not null,
  url          text,
  notes        text
);

create table public.import_runs (
  id              bigint generated always as identity primary key,
  source_id       bigint not null references public.data_sources (id),
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  status          text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  rows_upserted   int,
  error           text
);
create index on public.import_runs (source_id, started_at desc);

-- ---------------------------------------------------------------------------
-- User data (optional accounts). No addresses, ever.
-- ---------------------------------------------------------------------------

-- One row per thing a user follows. Each kind of followable thing gets its
-- own nullable foreign key (so deletes cascade and joins stay simple), and
-- exactly one must be set. To make something new followable later
-- (projects, offices, jurisdictions...), add a column, extend the check and
-- add a partial unique index.
create table public.follows (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person_id     bigint references public.people (id) on delete cascade,
  bill_id       bigint references public.bills (id) on delete cascade,
  committee_id  bigint references public.committees (id) on delete cascade,
  created_at    timestamptz not null default now(),
  check (num_nonnulls(person_id, bill_id, committee_id) = 1)
);
create unique index follows_user_person on public.follows (user_id, person_id) where person_id is not null;
create unique index follows_user_bill on public.follows (user_id, bill_id) where bill_id is not null;
create unique index follows_user_committee on public.follows (user_id, committee_id) where committee_id is not null;
create index on public.follows (person_id);
create index on public.follows (bill_id);
create index on public.follows (committee_id);

create table public.saved_districts (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  district_id  bigint not null references public.districts (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, district_id)
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'jurisdictions', 'districts', 'bodies', 'offices', 'people', 'terms',
    'bills', 'finance_committees', 'finance_summaries'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Views and functions used by the app
-- ---------------------------------------------------------------------------

-- Everyone currently in office, with the context needed to display them.
create view public.current_officeholders
with (security_invoker = true) as
select
  t.id            as term_id,
  p.id            as person_id,
  p.full_name,
  p.photo_url,
  t.party,
  t.start_date,
  t.end_date,
  o.id            as office_id,
  o.title,
  o.role,
  o.seat_label,
  b.id            as body_id,
  b.name          as body_name,
  j.id            as jurisdiction_id,
  j.name          as jurisdiction_name,
  j.level,
  d.id            as district_id,
  d.code          as district_code,
  d.district_type,
  coalesce(d.state_code, j.state_code) as state_code
from public.terms t
join public.people p        on p.id = t.person_id
join public.offices o       on o.id = t.office_id
join public.jurisdictions j on j.id = o.jurisdiction_id
left join public.bodies b    on b.id = o.body_id
left join public.districts d on d.id = o.district_id
where t.start_date <= current_date
  and (t.end_date is null or t.end_date >= current_date);

-- Officials who represent a set of districts: the district holders
-- themselves, statewide offices for those states (U.S. senators, governors),
-- and nationwide offices (President, Vice President).
create or replace function public.officials_for_districts(district_ids bigint[])
returns setof public.current_officeholders
language sql
stable
set search_path = ''
as $$
  with picked as (
    select id, state_code from public.districts where id = any (district_ids)
  )
  select c.*
  from public.current_officeholders c
  where c.district_id in (select id from picked)
     or (c.district_type = 'statewide'
         and c.state_code in (select state_code from picked))
     or (c.district_id is null and c.level = 'federal')
     or (c.district_id is null and c.level = 'state'
         and c.state_code in (select state_code from picked))
  order by
    case c.level when 'federal' then 0 when 'state' then 1 else 2 end,
    case c.role when 'executive' then 0 else 1 end,
    c.body_name nulls first,
    c.full_name;
$$;

-- Districts that overlap a ZIP code, largest share first.
create or replace function public.districts_for_zip(zip text)
returns table (
  district_id bigint,
  code text,
  name text,
  district_type text,
  state_code char(2),
  population_share numeric
)
language sql
stable
set search_path = ''
as $$
  select d.id, d.code, d.name, d.district_type, d.state_code, z.population_share
  from public.zip_districts z
  join public.districts d on d.id = z.district_id
  where z.zcta = left(zip, 5)
    and (d.valid_to is null or d.valid_to >= current_date)
  order by d.district_type, z.population_share desc nulls last;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
-- Public data: anyone can read; nobody but the service role can write.

do $$
declare t text;
begin
  foreach t in array array[
    'jurisdictions', 'districts', 'zip_districts', 'bodies', 'offices',
    'people', 'person_identifiers', 'person_contacts', 'terms',
    'legislative_sessions', 'committees', 'committee_memberships',
    'bills', 'bill_sponsorships', 'bill_actions', 'subjects', 'bill_subjects',
    'vote_events', 'votes', 'ideology_scores',
    'finance_committees', 'finance_summaries', 'contributors',
    'contribution_totals', 'outside_spending',
    'data_sources', 'import_runs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Public read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end;
$$;

grant select on public.current_officeholders to anon, authenticated;
grant execute on function public.officials_for_districts(bigint[]) to anon, authenticated;
grant execute on function public.districts_for_zip(text) to anon, authenticated;

-- User data: each user sees and changes only their own rows.
alter table public.follows enable row level security;
alter table public.saved_districts enable row level security;

create policy "Users read own follows" on public.follows
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own follows" on public.follows
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users remove own follows" on public.follows
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Users read own districts" on public.saved_districts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own districts" on public.saved_districts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users remove own districts" on public.saved_districts
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, delete on public.follows to authenticated;
grant select, insert, delete on public.saved_districts to authenticated;
