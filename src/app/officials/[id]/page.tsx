import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FollowButton } from "@/components/follow-button";
import { Avatar } from "@/components/official-card";
import { SetupNotice } from "@/components/setup-notice";
import { getPerson } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function OfficialPage({ params }: PageProps<"/officials/[id]">) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Official params={params} />
    </Suspense>
  );
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const CONTACT_LABELS: Record<string, string> = {
  website: "Website",
  contact_form: "Contact form",
  phone: "Phone",
  office_address: "Office",
  twitter: "X / Twitter",
  facebook: "Facebook",
  youtube: "YouTube",
  instagram: "Instagram",
  bluesky: "Bluesky",
  mastodon: "Mastodon",
};

async function Official({ params }: { params: PageProps<"/officials/[id]">["params"] }) {
  if (!isSupabaseConfigured) return <SetupNotice />;
  const { id } = await params;
  const personId = Number(id);
  if (!Number.isInteger(personId)) notFound();
  const person = await getPerson(personId);
  if (!person) notFound();

  const current = person.terms[0];
  const contacts = person.person_contacts.filter((c) => c.kind in CONTACT_LABELS && c.kind !== "rss");

  return (
    <div className="space-y-8">
      <title>{person.full_name}</title>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={person.full_name} src={person.photo_url} size={96} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold">{person.full_name}</h1>
          {current?.offices && (
            <p className="text-black/70 dark:text-white/70">
              {current.offices.title}
              {current.offices.districts ? ` · ${current.offices.districts.name}` : ""}
              {current.party ? ` · ${current.party}` : ""}
            </p>
          )}
        </div>
        <Suspense fallback={null}>
          <FollowButton personId={person.id} />
        </Suspense>
      </header>

      <div className="grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-medium">Recent votes</h2>
          {person.recentVotes.length === 0 ? (
            <p className="text-black/60 dark:text-white/60">No votes imported yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {person.recentVotes.map((v, i) => (
                <li key={v.vote_events?.id ?? i}>
                  <span className="font-medium capitalize">{v.option.replace("_", " ")}</span>
                  {" · "}
                  {v.vote_events?.bills ? (
                    <Link href={`/bills/${v.vote_events.bills.id}`} className="hover:underline">
                      {v.vote_events.bills.identifier}
                    </Link>
                  ) : null}{" "}
                  {v.vote_events?.question} ({v.vote_events?.vote_date})
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">Campaign finance</h2>
          {person.finance.length === 0 ? (
            <p className="text-black/60 dark:text-white/60">No finance data imported yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-black/60 dark:text-white/60">
                  <th className="py-1">Cycle</th>
                  <th>Raised</th>
                  <th>Spent</th>
                  <th>Cash on hand</th>
                </tr>
              </thead>
              <tbody>
                {person.finance.map((f) => (
                  <tr key={f.cycle}>
                    <td className="py-1">{f.cycle}</td>
                    <td>{f.receipts != null ? money.format(f.receipts) : "–"}</td>
                    <td>{f.disbursements != null ? money.format(f.disbursements) : "–"}</td>
                    <td>{f.cash_on_hand != null ? money.format(f.cash_on_hand) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">Sponsored bills</h2>
          {person.sponsoredBills.length === 0 ? (
            <p className="text-black/60 dark:text-white/60">No bills imported yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {person.sponsoredBills.map((s) =>
                s.bills ? (
                  <li key={s.bills.id}>
                    <Link href={`/bills/${s.bills.id}`} className="hover:underline">
                      <span className="font-medium">{s.bills.identifier}</span> {s.bills.title}
                    </Link>
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">Service history</h2>
          <ul className="space-y-1 text-sm">
            {person.terms.map((t) => (
              <li key={t.id}>
                {t.offices?.title}
                {t.offices?.districts ? ` (${t.offices.districts.code})` : ""}, {t.start_date.slice(0, 4)}
                {"–"}
                {t.end_date ? t.end_date.slice(0, 4) : "present"}
                {t.party ? ` · ${t.party}` : ""}
              </li>
            ))}
          </ul>
        </section>

        {contacts.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-medium">Contact</h2>
            <ul className="space-y-1 text-sm">
              {contacts.map((c) => (
                <li key={`${c.kind}-${c.value}`}>
                  <span className="text-black/60 dark:text-white/60">{CONTACT_LABELS[c.kind]}: </span>
                  {c.value.startsWith("http") ? (
                    <a href={c.value} className="break-all hover:underline" rel="noopener noreferrer">
                      {c.value}
                    </a>
                  ) : (
                    c.value
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
