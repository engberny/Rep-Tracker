// Shapes returned by the queries in data.ts. These are hand-written for now;
// once the Supabase project exists you can generate full types with
// `npm run db:types` and replace them gradually.

export type PersonSummary = {
  id: number;
  full_name: string;
  photo_url: string | null;
};

export type BillSummary = {
  id: number;
  identifier: string;
  title: string;
  latest_action_date: string | null;
  latest_action_text: string | null;
};

export type District = {
  id: number;
  code: string;
  name: string;
  district_type: string;
  state_code: string | null;
  population_share?: number | null;
};

export type Officeholder = {
  term_id: number;
  person_id: number;
  full_name: string;
  photo_url: string | null;
  party: string | null;
  start_date: string;
  end_date: string | null;
  office_id: number;
  title: string;
  role: string;
  seat_label: string | null;
  body_name: string | null;
  jurisdiction_name: string;
  level: string;
  district_id: number | null;
  district_code: string | null;
  district_type: string | null;
  state_code: string | null;
};

export type PersonDetail = {
  id: number;
  full_name: string;
  photo_url: string | null;
  birth_date: string | null;
  biography: string | null;
  person_contacts: { kind: string; value: string; label: string | null }[];
  person_identifiers: { scheme: string; value: string }[];
  terms: {
    id: number;
    party: string | null;
    start_date: string;
    end_date: string | null;
    offices: {
      title: string;
      seat_label: string | null;
      bodies: { name: string } | null;
      districts: { code: string; name: string } | null;
    } | null;
  }[];
  recentVotes: {
    option: string;
    vote_events: {
      id: number;
      vote_date: string;
      question: string | null;
      result: string | null;
      bills: { id: number; identifier: string; title: string } | null;
    } | null;
  }[];
  sponsoredBills: {
    kind: string;
    bills: { id: number; identifier: string; title: string; latest_action_date: string | null } | null;
  }[];
  finance: {
    cycle: number;
    receipts: number | null;
    disbursements: number | null;
    cash_on_hand: number | null;
    coverage_end: string | null;
  }[];
};

export type BillDetail = {
  id: number;
  identifier: string;
  title: string;
  short_title: string | null;
  summary: string | null;
  introduced_date: string | null;
  status: string | null;
  latest_action_date: string | null;
  latest_action_text: string | null;
  source_url: string | null;
  bill_sponsorships: { kind: string; people: { id: number; full_name: string } | null }[];
  bill_actions: { action_date: string; description: string }[];
  vote_events: {
    id: number;
    vote_date: string;
    question: string | null;
    result: string | null;
    yes_count: number | null;
    no_count: number | null;
    bodies: { name: string } | null;
  }[];
};
