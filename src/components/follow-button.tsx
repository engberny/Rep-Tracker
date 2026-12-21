import Link from "next/link";

import { followPerson, unfollowPerson } from "@/app/actions";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

const buttonClass =
  "rounded-md border border-black/20 px-3 py-1.5 text-sm font-medium hover:bg-black/5 dark:border-white/25 dark:hover:bg-white/10";

export async function FollowButton({ personId }: { personId: number }) {
  if (!isSupabaseConfigured) return null;
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" className={buttonClass}>
        Sign in to follow
      </Link>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("follows")
    .select("id")
    .eq("person_id", personId)
    .maybeSingle();
  const following = Boolean(data);

  return (
    <form action={(following ? unfollowPerson : followPerson).bind(null, personId)}>
      <button type="submit" className={buttonClass}>
        {following ? "Following ✓" : "Follow"}
      </button>
    </form>
  );
}
