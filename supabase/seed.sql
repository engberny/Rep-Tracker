-- Reference data every environment needs. Safe to re-run.
-- Officials, bills, votes and finance data come from the import pipeline
-- (pipeline/), not from this file.

insert into public.jurisdictions (ocd_id, name, level)
values ('ocd-division/country:us', 'United States', 'federal')
on conflict (ocd_id) do nothing;

-- States, DC and territories. DC and the territories are stored at the
-- 'state' level because they play that role for lookups; they elect House
-- delegates but no senators.
with s(code, fips, name, ocd, has_senators) as (values
  ('AL', '01', 'Alabama', 'ocd-division/country:us/state:al', true),
  ('AK', '02', 'Alaska', 'ocd-division/country:us/state:ak', true),
  ('AZ', '04', 'Arizona', 'ocd-division/country:us/state:az', true),
  ('AR', '05', 'Arkansas', 'ocd-division/country:us/state:ar', true),
  ('CA', '06', 'California', 'ocd-division/country:us/state:ca', true),
  ('CO', '08', 'Colorado', 'ocd-division/country:us/state:co', true),
  ('CT', '09', 'Connecticut', 'ocd-division/country:us/state:ct', true),
  ('DE', '10', 'Delaware', 'ocd-division/country:us/state:de', true),
  ('DC', '11', 'District of Columbia', 'ocd-division/country:us/district:dc', false),
  ('FL', '12', 'Florida', 'ocd-division/country:us/state:fl', true),
  ('GA', '13', 'Georgia', 'ocd-division/country:us/state:ga', true),
  ('HI', '15', 'Hawaii', 'ocd-division/country:us/state:hi', true),
  ('ID', '16', 'Idaho', 'ocd-division/country:us/state:id', true),
  ('IL', '17', 'Illinois', 'ocd-division/country:us/state:il', true),
  ('IN', '18', 'Indiana', 'ocd-division/country:us/state:in', true),
  ('IA', '19', 'Iowa', 'ocd-division/country:us/state:ia', true),
  ('KS', '20', 'Kansas', 'ocd-division/country:us/state:ks', true),
  ('KY', '21', 'Kentucky', 'ocd-division/country:us/state:ky', true),
  ('LA', '22', 'Louisiana', 'ocd-division/country:us/state:la', true),
  ('ME', '23', 'Maine', 'ocd-division/country:us/state:me', true),
  ('MD', '24', 'Maryland', 'ocd-division/country:us/state:md', true),
  ('MA', '25', 'Massachusetts', 'ocd-division/country:us/state:ma', true),
  ('MI', '26', 'Michigan', 'ocd-division/country:us/state:mi', true),
  ('MN', '27', 'Minnesota', 'ocd-division/country:us/state:mn', true),
  ('MS', '28', 'Mississippi', 'ocd-division/country:us/state:ms', true),
  ('MO', '29', 'Missouri', 'ocd-division/country:us/state:mo', true),
  ('MT', '30', 'Montana', 'ocd-division/country:us/state:mt', true),
  ('NE', '31', 'Nebraska', 'ocd-division/country:us/state:ne', true),
  ('NV', '32', 'Nevada', 'ocd-division/country:us/state:nv', true),
  ('NH', '33', 'New Hampshire', 'ocd-division/country:us/state:nh', true),
  ('NJ', '34', 'New Jersey', 'ocd-division/country:us/state:nj', true),
  ('NM', '35', 'New Mexico', 'ocd-division/country:us/state:nm', true),
  ('NY', '36', 'New York', 'ocd-division/country:us/state:ny', true),
  ('NC', '37', 'North Carolina', 'ocd-division/country:us/state:nc', true),
  ('ND', '38', 'North Dakota', 'ocd-division/country:us/state:nd', true),
  ('OH', '39', 'Ohio', 'ocd-division/country:us/state:oh', true),
  ('OK', '40', 'Oklahoma', 'ocd-division/country:us/state:ok', true),
  ('OR', '41', 'Oregon', 'ocd-division/country:us/state:or', true),
  ('PA', '42', 'Pennsylvania', 'ocd-division/country:us/state:pa', true),
  ('RI', '44', 'Rhode Island', 'ocd-division/country:us/state:ri', true),
  ('SC', '45', 'South Carolina', 'ocd-division/country:us/state:sc', true),
  ('SD', '46', 'South Dakota', 'ocd-division/country:us/state:sd', true),
  ('TN', '47', 'Tennessee', 'ocd-division/country:us/state:tn', true),
  ('TX', '48', 'Texas', 'ocd-division/country:us/state:tx', true),
  ('UT', '49', 'Utah', 'ocd-division/country:us/state:ut', true),
  ('VT', '50', 'Vermont', 'ocd-division/country:us/state:vt', true),
  ('VA', '51', 'Virginia', 'ocd-division/country:us/state:va', true),
  ('WA', '53', 'Washington', 'ocd-division/country:us/state:wa', true),
  ('WV', '54', 'West Virginia', 'ocd-division/country:us/state:wv', true),
  ('WI', '55', 'Wisconsin', 'ocd-division/country:us/state:wi', true),
  ('WY', '56', 'Wyoming', 'ocd-division/country:us/state:wy', true),
  ('AS', '60', 'American Samoa', 'ocd-division/country:us/territory:as', false),
  ('GU', '66', 'Guam', 'ocd-division/country:us/territory:gu', false),
  ('MP', '69', 'Northern Mariana Islands', 'ocd-division/country:us/territory:mp', false),
  ('PR', '72', 'Puerto Rico', 'ocd-division/country:us/territory:pr', false),
  ('VI', '78', 'U.S. Virgin Islands', 'ocd-division/country:us/territory:vi', false)
)
insert into public.jurisdictions (ocd_id, name, level, parent_id, state_code, fips_code)
select s.ocd, s.name, 'state',
       (select id from public.jurisdictions where ocd_id = 'ocd-division/country:us'),
       s.code, s.fips
from s
on conflict (ocd_id) do nothing;

-- Statewide districts used by U.S. Senate seats (50 states only).
with s(code, fips, name, ocd, has_senators) as (values
  ('AL', '01', 'Alabama', 'ocd-division/country:us/state:al', true),
  ('AK', '02', 'Alaska', 'ocd-division/country:us/state:ak', true),
  ('AZ', '04', 'Arizona', 'ocd-division/country:us/state:az', true),
  ('AR', '05', 'Arkansas', 'ocd-division/country:us/state:ar', true),
  ('CA', '06', 'California', 'ocd-division/country:us/state:ca', true),
  ('CO', '08', 'Colorado', 'ocd-division/country:us/state:co', true),
  ('CT', '09', 'Connecticut', 'ocd-division/country:us/state:ct', true),
  ('DE', '10', 'Delaware', 'ocd-division/country:us/state:de', true),
  ('DC', '11', 'District of Columbia', 'ocd-division/country:us/district:dc', false),
  ('FL', '12', 'Florida', 'ocd-division/country:us/state:fl', true),
  ('GA', '13', 'Georgia', 'ocd-division/country:us/state:ga', true),
  ('HI', '15', 'Hawaii', 'ocd-division/country:us/state:hi', true),
  ('ID', '16', 'Idaho', 'ocd-division/country:us/state:id', true),
  ('IL', '17', 'Illinois', 'ocd-division/country:us/state:il', true),
  ('IN', '18', 'Indiana', 'ocd-division/country:us/state:in', true),
  ('IA', '19', 'Iowa', 'ocd-division/country:us/state:ia', true),
  ('KS', '20', 'Kansas', 'ocd-division/country:us/state:ks', true),
  ('KY', '21', 'Kentucky', 'ocd-division/country:us/state:ky', true),
  ('LA', '22', 'Louisiana', 'ocd-division/country:us/state:la', true),
  ('ME', '23', 'Maine', 'ocd-division/country:us/state:me', true),
  ('MD', '24', 'Maryland', 'ocd-division/country:us/state:md', true),
  ('MA', '25', 'Massachusetts', 'ocd-division/country:us/state:ma', true),
  ('MI', '26', 'Michigan', 'ocd-division/country:us/state:mi', true),
  ('MN', '27', 'Minnesota', 'ocd-division/country:us/state:mn', true),
  ('MS', '28', 'Mississippi', 'ocd-division/country:us/state:ms', true),
  ('MO', '29', 'Missouri', 'ocd-division/country:us/state:mo', true),
  ('MT', '30', 'Montana', 'ocd-division/country:us/state:mt', true),
  ('NE', '31', 'Nebraska', 'ocd-division/country:us/state:ne', true),
  ('NV', '32', 'Nevada', 'ocd-division/country:us/state:nv', true),
  ('NH', '33', 'New Hampshire', 'ocd-division/country:us/state:nh', true),
  ('NJ', '34', 'New Jersey', 'ocd-division/country:us/state:nj', true),
  ('NM', '35', 'New Mexico', 'ocd-division/country:us/state:nm', true),
  ('NY', '36', 'New York', 'ocd-division/country:us/state:ny', true),
  ('NC', '37', 'North Carolina', 'ocd-division/country:us/state:nc', true),
  ('ND', '38', 'North Dakota', 'ocd-division/country:us/state:nd', true),
  ('OH', '39', 'Ohio', 'ocd-division/country:us/state:oh', true),
  ('OK', '40', 'Oklahoma', 'ocd-division/country:us/state:ok', true),
  ('OR', '41', 'Oregon', 'ocd-division/country:us/state:or', true),
  ('PA', '42', 'Pennsylvania', 'ocd-division/country:us/state:pa', true),
  ('RI', '44', 'Rhode Island', 'ocd-division/country:us/state:ri', true),
  ('SC', '45', 'South Carolina', 'ocd-division/country:us/state:sc', true),
  ('SD', '46', 'South Dakota', 'ocd-division/country:us/state:sd', true),
  ('TN', '47', 'Tennessee', 'ocd-division/country:us/state:tn', true),
  ('TX', '48', 'Texas', 'ocd-division/country:us/state:tx', true),
  ('UT', '49', 'Utah', 'ocd-division/country:us/state:ut', true),
  ('VT', '50', 'Vermont', 'ocd-division/country:us/state:vt', true),
  ('VA', '51', 'Virginia', 'ocd-division/country:us/state:va', true),
  ('WA', '53', 'Washington', 'ocd-division/country:us/state:wa', true),
  ('WV', '54', 'West Virginia', 'ocd-division/country:us/state:wv', true),
  ('WI', '55', 'Wisconsin', 'ocd-division/country:us/state:wi', true),
  ('WY', '56', 'Wyoming', 'ocd-division/country:us/state:wy', true),
  ('AS', '60', 'American Samoa', 'ocd-division/country:us/territory:as', false),
  ('GU', '66', 'Guam', 'ocd-division/country:us/territory:gu', false),
  ('MP', '69', 'Northern Mariana Islands', 'ocd-division/country:us/territory:mp', false),
  ('PR', '72', 'Puerto Rico', 'ocd-division/country:us/territory:pr', false),
  ('VI', '78', 'U.S. Virgin Islands', 'ocd-division/country:us/territory:vi', false)
)
insert into public.districts (jurisdiction_id, district_type, state_code, code, name, ocd_id, geoid)
select (select id from public.jurisdictions where ocd_id = 'ocd-division/country:us'),
       'statewide', s.code, s.code, s.name, s.ocd, s.fips
from s
where s.has_senators
on conflict (jurisdiction_id, district_type, code, valid_from) do nothing;

-- Federal bodies.
insert into public.bodies (jurisdiction_id, name, short_name, classification, website)
select j.id, b.name, b.short_name, b.classification, b.website
from public.jurisdictions j,
     (values
       ('U.S. Senate', 'Senate', 'upper', 'https://www.senate.gov'),
       ('U.S. House of Representatives', 'House', 'lower', 'https://www.house.gov'),
       ('Executive Office of the President', 'White House', 'executive', 'https://www.whitehouse.gov')
     ) as b(name, short_name, classification, website)
where j.ocd_id = 'ocd-division/country:us'
on conflict (jurisdiction_id, name) do nothing;

-- Nationwide executive offices.
insert into public.offices (jurisdiction_id, body_id, district_id, title, role)
select j.id, b.id, null, o.title, 'executive'
from public.jurisdictions j
join public.bodies b on b.jurisdiction_id = j.id and b.name = 'Executive Office of the President'
cross join (values ('President'), ('Vice President')) as o(title)
where j.ocd_id = 'ocd-division/country:us'
on conflict (jurisdiction_id, body_id, district_id, title, seat_label) do nothing;

-- Data sources the pipeline records import runs against.
insert into public.data_sources (key, name, url, notes) values
  ('congress_legislators', 'unitedstates/congress-legislators', 'https://github.com/unitedstates/congress-legislators', 'Members, terms, ids, contact and social accounts. Public domain.'),
  ('congress_gov', 'Congress.gov API', 'https://api.congress.gov', 'Bills, actions, cosponsors, committees, House votes. Free key.'),
  ('house_clerk', 'House Clerk roll call XML', 'https://clerk.house.gov', 'House roll call votes before 2023.'),
  ('senate_votes', 'Senate.gov roll call XML', 'https://www.senate.gov', 'Senate roll call votes.'),
  ('voteview', 'Voteview', 'https://voteview.com', 'Historical votes and DW-NOMINATE scores.'),
  ('openfec', 'OpenFEC API', 'https://api.open.fec.gov', 'Campaign finance totals, top contributors, outside spending.'),
  ('census_zcta_cd', 'Census ZCTA to congressional district relationship file', 'https://www.census.gov/geographies/reference-files/time-series/geo/relationship-files.html', 'ZIP lookup crosswalk.')
on conflict (key) do nothing;
