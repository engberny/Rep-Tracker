import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SetupNotice } from "@/components/setup-notice";
import { getBill } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function BillPage({ params }: PageProps<"/bills/[id]">) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Bill params={params} />
    </Suspense>
  );
}

async function Bill({ params }: { params: PageProps<"/bills/[id]">["params"] }) {
  if (!isSupabaseConfigured) return <SetupNotice />;
  const { id } = await params;
  const billId = Number(id);
  if (!Number.isInteger(billId)) notFound();
  const bill = await getBill(billId);
  if (!bill) notFound();

  const sponsor = bill.bill_sponsorships.find((s) => s.kind === "sponsor")?.people;
  const cosponsors = bill.bill_sponsorships.filter((s) => s.kind === "cosponsor");

  return (
    <div className="space-y-8">
      <title>{bill.identifier}</title>
      <header className="space-y-2">
        <p className="text-sm font-medium text-black/60 dark:text-white/60">{bill.identifier}</p>
        <h1 className="text-2xl font-semibold">{bill.short_title ?? bill.title}</h1>
        {bill.short_title && <p className="text-black/70 dark:text-white/70">{bill.title}</p>}
        <p className="text-sm">
          {sponsor && (
            <>
              Sponsored by{" "}
              <Link href={`/officials/${sponsor.id}`} className="underline">
                {sponsor.full_name}
              </Link>
              {cosponsors.length > 0 ? ` with ${cosponsors.length} cosponsors` : ""}.{" "}
            </>
          )}
          {bill.introduced_date && <>Introduced {bill.introduced_date}.</>}
        </p>
        {bill.source_url && (
          <a href={bill.source_url} className="text-sm underline" rel="noopener noreferrer">
            Read on Congress.gov
          </a>
        )}
      </header>

      {bill.summary && (
        <section>
          <h2 className="mb-2 text-lg font-medium">Summary</h2>
          <p className="whitespace-pre-line">{bill.summary}</p>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-medium">Roll call votes</h2>
        {bill.vote_events.length === 0 ? (
          <p className="text-black/60 dark:text-white/60">No recorded votes yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {bill.vote_events.map((v) => (
              <li key={v.id}>
                {v.vote_date} · {v.bodies?.name} · {v.question}: <strong>{v.result}</strong> ({v.yes_count}–
                {v.no_count})
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Actions</h2>
        <ul className="space-y-1 text-sm">
          {bill.bill_actions.map((a, i) => (
            <li key={i}>
              <span className="text-black/60 dark:text-white/60">{a.action_date}</span> {a.description}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
