import type { Metadata } from "next";
import { Suspense } from "react";

import { SetupNotice } from "@/components/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import type { District } from "@/lib/types";

import { FindOfficials } from "./find-officials";

export const metadata: Metadata = { title: "Find my officials" };

export default function FindPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Find my officials</h1>
        <p className="max-w-2xl text-black/70 dark:text-white/70">
          Start with the ZIP code where you vote. If it covers more than one district you can
          pick yours, or enter your exact address. Your choice is kept in this browser only.
        </p>
      </div>
      {isSupabaseConfigured ? (
        <Suspense fallback={<p>Loading…</p>}>
          <FindWithAccount />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function FindWithAccount() {
  const user = await getCurrentUser();
  let savedDistricts: District[] = [];
  if (user) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("saved_districts")
      .select("districts (id, code, name, district_type, state_code)");
    savedDistricts = (data ?? []).flatMap((row) => (row.districts ? [row.districts as unknown as District] : []));
  }
  return <FindOfficials signedIn={Boolean(user)} savedDistricts={savedDistricts} />;
}
