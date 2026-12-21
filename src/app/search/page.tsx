import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Avatar } from "@/components/official-card";
import { SearchForm } from "@/components/search-form";
import { SetupNotice } from "@/components/setup-notice";
import { searchBills, searchPeople } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Search</h1>
      <Suspense fallback={<SearchForm />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").slice(0, 100);

  if (!isSupabaseConfigured) {
    return (
      <>
        <SearchForm defaultValue={query} />
        <SetupNotice />
      </>
    );
  }

  const [people, bills] = query ? await Promise.all([searchPeople(query), searchBills(query)]) : [[], []];

  return (
    <>
      <SearchForm defaultValue={query} />
      {query && (
        <div className="grid gap-8 md:grid-cols-2">
          <section>
            <h2 className="mb-3 text-lg font-medium">Officials</h2>
            {people.length === 0 ? (
              <p className="text-black/60 dark:text-white/60">No officials match.</p>
            ) : (
              <ul className="space-y-2">
                {people.map((p) => (
                  <li key={p.id}>
                    <Link href={`/officials/${p.id}`} className="flex items-center gap-3 hover:underline">
                      <Avatar name={p.full_name} src={p.photo_url} size={40} />
                      {p.full_name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-lg font-medium">Bills</h2>
            {bills.length === 0 ? (
              <p className="text-black/60 dark:text-white/60">No bills match.</p>
            ) : (
              <ul className="space-y-3">
                {bills.map((b) => (
                  <li key={b.id}>
                    <Link href={`/bills/${b.id}`} className="hover:underline">
                      <span className="font-medium">{b.identifier}</span> {b.title}
                    </Link>
                    {b.latest_action_text && (
                      <p className="text-sm text-black/60 dark:text-white/60">
                        {b.latest_action_date}: {b.latest_action_text}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
