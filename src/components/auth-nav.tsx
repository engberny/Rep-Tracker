import Link from "next/link";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";

export async function AuthNav() {
  const user = isSupabaseConfigured ? await getCurrentUser() : null;
  return user ? (
    <Link href="/account" className="hover:underline">
      My account
    </Link>
  ) : (
    <Link href="/login" className="hover:underline">
      Sign in
    </Link>
  );
}
