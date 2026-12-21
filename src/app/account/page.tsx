import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/app/actions";
import { Avatar } from "@/components/official-card";
import { SetupNotice } from "@/components/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My account" };

export default function AccountPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">My account</h1>
      {isSupabaseConfigured ? (
        <Suspense fallback={<p>Loading…</p>}>
          <Account />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Account() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [{ data: follows }, { data: districts }] = await Promise.all([
    supabase
      .from("follows")
      .select("id, people (id, full_name, photo_url)")
      .not("person_id", "is", null)
      .order("created_at", { ascending: false }),
    supabase.from("saved_districts").select("districts (id, name)"),
  ]);

  type FollowRow = { id: number; people: { id: number; full_name: string; photo_url: string | null } | null };
  type DistrictRow = { districts: { id: number; name: string } | null };

  return (
    <div className="space-y-8">
      <p className="text-black/70 dark:text-white/70">Signed in as {user.email}</p>

      <section>
        <h2 className="mb-3 text-lg font-medium">Officials you follow</h2>
        {!follows?.length ? (
          <p className="text-black/60 dark:text-white/60">
            You aren&apos;t following anyone yet. <Link href="/find" className="underline">Find your officials</Link>.
          </p>
        ) : (
          <ul className="space-y-2">
            {(follows as unknown as FollowRow[]).map((f) =>
              f.people ? (
                <li key={f.id}>
                  <Link href={`/officials/${f.people.id}`} className="flex items-center gap-3 hover:underline">
                    <Avatar name={f.people.full_name} src={f.people.photo_url} size={40} />
                    {f.people.full_name}
                  </Link>
                </li>
              ) : null,
            )}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Saved districts</h2>
        {!districts?.length ? (
          <p className="text-black/60 dark:text-white/60">None saved.</p>
        ) : (
          <ul className="list-disc pl-5">
            {(districts as unknown as DistrictRow[]).map((d) =>
              d.districts ? <li key={d.districts.id}>{d.districts.name}</li> : null,
            )}
          </ul>
        )}
      </section>

      <form action={signOut}>
        <button className="rounded-md border border-black/20 px-3 py-1.5 text-sm dark:border-white/25">Sign out</button>
      </form>
    </div>
  );
}
