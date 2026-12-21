import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

// The sign-in email links here. Exchange the one-time code for a session
// cookie, then send the user on to where they were going.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/account";
  // Only allow same-site relative redirects.
  const destination = next.startsWith("/") && !next.startsWith("//") ? next : "/account";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${destination}`);
  }
  return NextResponse.redirect(`${origin}/login?error=link`);
}
