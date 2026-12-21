import { geoidsForAddress } from "@/lib/census";
import { districtsByGeoid, districtsForZip } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

// POST so the ZIP code or address travels in the body, not the URL, and so
// never ends up in access logs. Nothing here is stored or logged.
export async function POST(request: Request) {
  if (!isSupabaseConfigured) {
    return Response.json({ error: "The database is not configured yet." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { zip?: unknown; address?: unknown } | null;

  if (typeof body?.zip === "string") {
    const zip = body.zip.trim();
    if (!/^\d{5}$/.test(zip)) {
      return Response.json({ error: "Enter a 5-digit ZIP code." }, { status: 400 });
    }
    const districts = await districtsForZip(zip);
    return Response.json({ districts });
  }

  if (typeof body?.address === "string") {
    const address = body.address.trim();
    if (address.length < 5 || address.length > 200) {
      return Response.json({ error: "Enter a full street address." }, { status: 400 });
    }
    let geoids: string[] | null;
    try {
      geoids = await geoidsForAddress(address);
    } catch {
      return Response.json({ error: "The address lookup service is unavailable. Try your ZIP code instead." }, { status: 502 });
    }
    if (!geoids) {
      return Response.json({ error: "We couldn't find that address. Check it, or use your ZIP code." }, { status: 404 });
    }
    const districts = await districtsByGeoid(geoids);
    return Response.json({ districts });
  }

  return Response.json({ error: "Send a zip or an address." }, { status: 400 });
}
