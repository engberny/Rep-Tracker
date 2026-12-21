import "server-only";

import { createPublicClient } from "./supabase/server";
import type {
  BillDetail,
  BillSummary,
  District,
  Officeholder,
  PersonDetail,
  PersonSummary,
} from "./types";

// All public research queries live here so pages stay simple and the
// queries are easy to find when the schema changes.

export async function searchPeople(query: string, limit = 20): Promise<PersonSummary[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await createPublicClient()
    .from("people")
    .select("id, full_name, photo_url")
    .ilike("full_name", `%${escapeLike(q)}%`)
    .order("last_name")
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

export async function searchBills(query: string, limit = 20): Promise<BillSummary[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await createPublicClient()
    .from("bills")
    .select("id, identifier, title, latest_action_date, latest_action_text")
    .textSearch("search", q, { type: "websearch", config: "english" })
    .order("latest_action_date", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

export async function getPerson(id: number): Promise<PersonDetail | null> {
  const supabase = createPublicClient();
  const { data: person, error } = await supabase
    .from("people")
    .select(
      `id, full_name, photo_url, birth_date, biography,
       person_contacts (kind, value, label),
       person_identifiers (scheme, value),
       terms (id, party, start_date, end_date,
              offices (title, seat_label,
                       bodies (name),
                       districts (code, name)))`,
    )
    .eq("id", id)
    .order("start_date", { referencedTable: "terms", ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!person) return null;

  const [votes, sponsored, finance] = await Promise.all([
    supabase
      .from("votes")
      .select(
        `option,
         vote_events (id, vote_date, question, result,
                      bills (id, identifier, title))`,
      )
      .eq("person_id", id)
      .order("vote_event_id", { ascending: false })
      .limit(20),
    supabase
      .from("bill_sponsorships")
      .select("kind, bills (id, identifier, title, latest_action_date)")
      .eq("person_id", id)
      .eq("kind", "sponsor")
      .limit(20),
    supabase
      .from("finance_summaries")
      .select("cycle, receipts, disbursements, cash_on_hand, coverage_end")
      .eq("person_id", id)
      .order("cycle", { ascending: false })
      .limit(3),
  ]);

  return {
    ...(person as unknown as Omit<PersonDetail, "recentVotes" | "sponsoredBills" | "finance">),
    recentVotes: (votes.data ?? []) as unknown as PersonDetail["recentVotes"],
    sponsoredBills: (sponsored.data ?? []) as unknown as PersonDetail["sponsoredBills"],
    finance: (finance.data ?? []) as PersonDetail["finance"],
  };
}

export async function getBill(id: number): Promise<BillDetail | null> {
  const { data, error } = await createPublicClient()
    .from("bills")
    .select(
      `id, identifier, title, short_title, summary, introduced_date, status,
       latest_action_date, latest_action_text, source_url,
       bill_sponsorships (kind, people (id, full_name)),
       bill_actions (action_date, description),
       vote_events (id, vote_date, question, result, yes_count, no_count,
                    bodies (name))`,
    )
    .eq("id", id)
    .order("action_date", { referencedTable: "bill_actions", ascending: false })
    .maybeSingle();
  if (error) throw error;
  return data as unknown as BillDetail | null;
}

export async function districtsForZip(zip: string): Promise<District[]> {
  const { data, error } = await createPublicClient().rpc("districts_for_zip", { zip });
  if (error) throw error;
  return (data ?? []).map((d: District & { district_id: number }) => ({ ...d, id: d.district_id }));
}

export async function districtsByGeoid(geoids: string[]): Promise<District[]> {
  if (geoids.length === 0) return [];
  const { data, error } = await createPublicClient()
    .from("districts")
    .select("id, code, name, district_type, state_code")
    .in("geoid", geoids)
    .is("valid_to", null);
  if (error) throw error;
  return data ?? [];
}

export async function districtsForState(state: string): Promise<District[]> {
  const { data, error } = await createPublicClient()
    .from("districts")
    .select("id, code, name, district_type, state_code")
    .eq("state_code", state)
    .in("district_type", ["statewide", "congressional"])
    .is("valid_to", null)
    .order("code");
  if (error) throw error;
  return data ?? [];
}

export async function officialsForDistricts(districtIds: number[]): Promise<Officeholder[]> {
  if (districtIds.length === 0) return [];
  const { data, error } = await createPublicClient().rpc("officials_for_districts", {
    district_ids: districtIds,
  });
  if (error) throw error;
  return data ?? [];
}

function escapeLike(value: string) {
  return value.replace(/[\\%_,()]/g, (c) => `\\${c}`);
}
