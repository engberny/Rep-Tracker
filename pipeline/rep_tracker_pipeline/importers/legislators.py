"""Import current members of Congress, the President and the Vice President.

Source: https://github.com/unitedstates/congress-legislators (public domain).
Loads people, external ids, contact details, social accounts, House
districts, offices and every term each current official has served.

Safe to re-run: everything is an upsert keyed on stable ids (bioguide).
"""

from __future__ import annotations

import json
import os
import urllib.request
from datetime import date
from pathlib import Path

import psycopg

from ..db import connect, import_run

BASE_URL = "https://raw.githubusercontent.com/unitedstates/congress-legislators/gh-pages"
PHOTO_URL = "https://unitedstates.github.io/images/congress/450x550/{bioguide}.jpg"
FEDERAL_OCD = "ocd-division/country:us"

# DC and territories elect non-voting members; Census gives their district
# GEOID suffix 98 instead of 00.
NON_STATES = {"DC", "AS", "GU", "MP", "PR", "VI"}

ID_SCHEMES = [
    "bioguide", "thomas", "lis", "govtrack", "opensecrets", "votesmart",
    "fec", "cspan", "icpsr", "wikidata", "ballotpedia", "maplight", "house_history",
]

SOCIAL_KINDS = {
    "twitter": "twitter",
    "facebook": "facebook",
    "youtube": "youtube",
    "instagram": "instagram",
    "mastodon": "mastodon",
    "bluesky": "bluesky",
}

# House seats per state from the 2020 census apportionment (118th Congress
# onward). Update after the 2030 census. Every current district is created
# even when the seat is vacant; any other district code is closed.
APPORTIONMENT_START = "2023-01-03"
HOUSE_SEATS = {"AL": 7, "AK": 1, "AZ": 9, "AR": 4, "CA": 52, "CO": 8, "CT": 5, "DE": 1, "FL": 28,
    "GA": 14, "HI": 2, "ID": 2, "IL": 17, "IN": 9, "IA": 4, "KS": 4, "KY": 6, "LA": 6,
    "ME": 2, "MD": 8, "MA": 9, "MI": 13, "MN": 8, "MS": 4, "MO": 8, "MT": 2, "NE": 3,
    "NV": 4, "NH": 2, "NJ": 12, "NM": 3, "NY": 26, "NC": 14, "ND": 1, "OH": 15, "OK": 5,
    "OR": 6, "PA": 17, "RI": 2, "SC": 7, "SD": 1, "TN": 9, "TX": 38, "UT": 4, "VT": 1,
    "VA": 11, "WA": 10, "WV": 2, "WI": 8, "WY": 1}

HOW = {"election": "elected", "appointment": "appointed", "special-election": "special_election", "succession": "succeeded"}


def fetch(name: str):
    """Read a data file from LEGISLATORS_DATA_DIR if set, else from GitHub."""
    local_dir = os.environ.get("LEGISLATORS_DATA_DIR")
    if local_dir:
        return json.loads((Path(local_dir) / name).read_text())
    req = urllib.request.Request(f"{BASE_URL}/{name}", headers={"User-Agent": "rep-tracker-pipeline"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.load(resp)


def ordinal(n: int) -> str:
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


class Loader:
    def __init__(self, cur: psycopg.Cursor):
        self.cur = cur
        self.rows = 0
        cur.execute("select id from public.jurisdictions where ocd_id = %s", (FEDERAL_OCD,))
        self.federal_id = cur.fetchone()[0]
        cur.execute(
            "select state_code, name, fips_code from public.jurisdictions where level = 'state'"
        )
        self.states = {code: (name, fips) for code, name, fips in cur.fetchall()}
        cur.execute("select name, id from public.bodies where jurisdiction_id = %s", (self.federal_id,))
        bodies = dict(cur.fetchall())
        self.senate_id = bodies["U.S. Senate"]
        self.house_id = bodies["U.S. House of Representatives"]
        self.exec_id = bodies["Executive Office of the President"]
        self._district_cache: dict[tuple[str, str], int] = {}
        self._office_cache: dict[tuple, int] = {}

    # -- geography ----------------------------------------------------------

    def district(self, district_type: str, state: str, number: int | None) -> int:
        if district_type == "statewide":
            code = state
        else:
            code = f"{state}-AL" if not number else f"{state}-{number:02d}"
        key = (district_type, code)
        if key in self._district_cache:
            return self._district_cache[key]

        state_name, fips = self.states[state]
        if district_type == "statewide":
            name, geoid = state_name, fips
        elif state in NON_STATES:
            name, geoid = f"{state_name} at-large delegate district", f"{fips}98"
        elif not number:
            name, geoid = f"{state_name} at-large congressional district", f"{fips}00"
        else:
            name, geoid = f"{state_name}'s {ordinal(number)} congressional district", f"{fips}{number:02d}"

        self.cur.execute(
            """
            insert into public.districts (jurisdiction_id, district_type, state_code, code, name, geoid)
            values (%s, %s, %s, %s, %s, %s)
            on conflict (jurisdiction_id, district_type, code, valid_from)
              do update set name = excluded.name, geoid = excluded.geoid
            returning id
            """,
            (self.federal_id, district_type, state, code, name, geoid),
        )
        district_id = self.cur.fetchone()[0]
        self._district_cache[key] = district_id
        return district_id

    def office(self, body_id: int, district_id: int | None, title: str, role: str, seat_label: str | None) -> int:
        key = (body_id, district_id, title, seat_label)
        if key in self._office_cache:
            return self._office_cache[key]
        self.cur.execute(
            """
            insert into public.offices (jurisdiction_id, body_id, district_id, title, role, seat_label)
            values (%s, %s, %s, %s, %s, %s)
            on conflict (jurisdiction_id, body_id, district_id, title, seat_label)
              do update set role = excluded.role
            returning id
            """,
            (self.federal_id, body_id, district_id, title, role, seat_label),
        )
        office_id = self.cur.fetchone()[0]
        self._office_cache[key] = office_id
        return office_id

    def office_for_term(self, term: dict) -> int:
        kind = term["type"]
        if kind == "sen":
            district_id = self.district("statewide", term["state"], None)
            return self.office(self.senate_id, district_id, "U.S. Senator", "legislator", f"Class {term['class']}")
        if kind == "rep":
            state = term["state"]
            district_id = self.district("congressional", state, term.get("district"))
            title = (
                "Resident Commissioner" if state == "PR"
                else "Delegate" if state in NON_STATES
                else "U.S. Representative"
            )
            return self.office(self.house_id, district_id, title, "legislator", None)
        if kind == "prez":
            return self.office(self.exec_id, None, "President", "executive", None)
        if kind == "viceprez":
            return self.office(self.exec_id, None, "Vice President", "executive", None)
        raise ValueError(f"Unknown term type {kind!r}")

    # -- people -------------------------------------------------------------

    def person(self, ids: dict, name: dict, bio: dict) -> int:
        # Match on bioguide when the person has served in Congress, else govtrack.
        scheme = "bioguide" if ids.get("bioguide") else "govtrack"
        key = str(ids[scheme])
        bioguide = ids.get("bioguide")
        full_name = name.get("official_full") or " ".join(
            p for p in (name.get("first"), name.get("middle"), name.get("last"), name.get("suffix")) if p
        )
        values = (
            full_name, name.get("first"), name.get("middle"), name.get("last"),
            name.get("suffix"), name.get("nickname"), bio.get("birthday"), bio.get("gender"),
            PHOTO_URL.format(bioguide=bioguide) if bioguide else None,
        )
        self.cur.execute(
            "select person_id from public.person_identifiers where scheme = %s and value = %s",
            (scheme, key),
        )
        row = self.cur.fetchone()
        if row:
            person_id = row[0]
            self.cur.execute(
                """
                update public.people set full_name = %s, first_name = %s, middle_name = %s,
                  last_name = %s, suffix = %s, nickname = %s, birth_date = %s, gender = %s,
                  photo_url = %s
                where id = %s
                """,
                (*values, person_id),
            )
        else:
            self.cur.execute(
                """
                insert into public.people (full_name, first_name, middle_name, last_name, suffix,
                  nickname, birth_date, gender, photo_url)
                values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                returning id
                """,
                values,
            )
            person_id = self.cur.fetchone()[0]
        self.rows += 1

        for scheme in ID_SCHEMES:
            raw = ids.get(scheme)
            for value in raw if isinstance(raw, list) else [raw]:
                if value in (None, ""):
                    continue
                self.cur.execute(
                    """
                    insert into public.person_identifiers (person_id, scheme, value)
                    values (%s, %s, %s)
                    on conflict (scheme, value) do update set person_id = excluded.person_id
                    """,
                    (person_id, scheme, str(value)),
                )
        return person_id

    def contacts(self, person_id: int, items: list[tuple[str, str, str | None]]) -> None:
        # Replace this person's contacts with the current set from the source.
        self.cur.execute("delete from public.person_contacts where person_id = %s", (person_id,))
        for kind, value, label in items:
            if value:
                self.cur.execute(
                    """
                    insert into public.person_contacts (person_id, kind, value, label)
                    values (%s, %s, %s, %s) on conflict do nothing
                    """,
                    (person_id, kind, value, label),
                )

    def terms(self, person_id: int, terms: list[dict]) -> None:
        for term in terms:
            office_id = self.office_for_term(term)
            self.cur.execute(
                """
                insert into public.terms (person_id, office_id, party, start_date, end_date, how)
                values (%s, %s, %s, %s, %s, %s)
                on conflict (person_id, office_id, start_date)
                  do update set party = excluded.party, end_date = excluded.end_date, how = excluded.how
                """,
                (person_id, office_id, term.get("party"), term["start"], term.get("end"), HOW.get(term.get("how"))),
            )
            self.rows += 1


def contact_items(term: dict, social: dict | None) -> list[tuple[str, str, str | None]]:
    items = [
        ("website", term.get("url"), None),
        ("contact_form", term.get("contact_form"), None),
        ("phone", term.get("phone"), "Washington office"),
        ("office_address", term.get("address"), "Washington office"),
        ("rss", term.get("rss_url"), None),
    ]
    for key, kind in SOCIAL_KINDS.items():
        if social and social.get(key):
            items.append((kind, str(social[key]), None))
    return items


def run() -> None:
    legislators = fetch("legislators-current.json")
    social = {s["id"]["bioguide"]: s.get("social", {}) for s in fetch("legislators-social-media.json")}
    executive = fetch("executive.json")
    today = date.today().isoformat()

    with connect() as conn, import_run(conn, "congress_legislators") as stats:
        with conn.cursor() as cur:
            loader = Loader(cur)

            for member in legislators:
                person_id = loader.person(member["id"], member["name"], member.get("bio", {}))
                loader.terms(person_id, member["terms"])
                latest = member["terms"][-1]
                loader.contacts(person_id, contact_items(latest, social.get(member["id"]["bioguide"])))

            # Only executives serving today (plus their full history).
            for official in executive:
                if not any(t["start"] <= today <= t.get("end", "9999-12-31") for t in official["terms"]):
                    continue
                person_id = loader.person(official["id"], official["name"], official.get("bio", {}))
                exec_terms = [t for t in official["terms"] if t["type"] in ("prez", "viceprez")]
                loader.terms(person_id, exec_terms)

            current_ids = []
            for state, seats in HOUSE_SEATS.items():
                numbers = [0] if seats == 1 else range(1, seats + 1)
                current_ids += [loader.district("congressional", state, n) for n in numbers]
            current_ids += [loader.district("congressional", t, 0) for t in sorted(NON_STATES)]
            cur.execute(
                """
                update public.districts set valid_to = %s::date - 1
                where jurisdiction_id = %s and district_type = 'congressional'
                  and valid_to is null and not (id = any(%s))
                """,
                (APPORTIONMENT_START, loader.federal_id, current_ids),
            )
            stats["rows"] = loader.rows
    print(f"congress_legislators: upserted {loader.rows} rows")
