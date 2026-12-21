import type { NextRequest } from "next/server";

import { districtsForState } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured) {
    return Response.json({ error: "The database is not configured yet." }, { status: 503 });
  }
  const state = request.nextUrl.searchParams.get("state")?.toUpperCase() ?? "";
  if (!/^[A-Z]{2}$/.test(state)) {
    return Response.json({ error: "Pick a state." }, { status: 400 });
  }
  return Response.json({ districts: await districtsForState(state) });
}
