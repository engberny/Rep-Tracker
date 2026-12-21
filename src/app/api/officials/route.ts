import { officialsForDistricts } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export async function POST(request: Request) {
  if (!isSupabaseConfigured) {
    return Response.json({ error: "The database is not configured yet." }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { districtIds?: unknown } | null;
  const ids = Array.isArray(body?.districtIds) ? body.districtIds : [];
  const districtIds = ids.filter((id): id is number => Number.isInteger(id)).slice(0, 20);
  if (districtIds.length === 0) {
    return Response.json({ error: "Pick at least one district." }, { status: 400 });
  }
  return Response.json({ officials: await officialsForDistricts(districtIds) });
}
