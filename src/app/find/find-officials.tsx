"use client";

import { useEffect, useState, useTransition } from "react";

import { saveDistricts } from "@/app/actions";
import { OfficialCard } from "@/components/official-card";
import { STATES } from "@/lib/states";
import type { District, Officeholder } from "@/lib/types";

// Chosen districts stay in this browser only (never on our servers) unless a
// signed-in user chooses to save them to their account.
const STORAGE_KEY = "rep-tracker:districts";

type Mode = "zip" | "pick" | "address";

const inputClass =
  "min-w-0 flex-1 rounded-md border border-black/20 bg-transparent px-3 py-2 dark:border-white/25";
const buttonClass = "rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50";

export function FindOfficials({
  signedIn,
  savedDistricts,
}: {
  signedIn: boolean;
  savedDistricts: District[];
}) {
  const [mode, setMode] = useState<Mode>("zip");
  const [choices, setChoices] = useState<District[]>([]);
  const [selected, setSelected] = useState<District | null>(null);
  const [officials, setOfficials] = useState<Officeholder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, startSaving] = useTransition();
  const [saved, setSaved] = useState(false);

  // Restore the last choice: this browser first, then the account.
  useEffect(() => {
    let initial: District | null = null;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) initial = (JSON.parse(stored) as District[])[0] ?? null;
    } catch {
      // Ignore unreadable storage.
    }
    initial ??= savedDistricts.find((d) => d.district_type === "congressional") ?? null;
    if (initial) void choose(initial, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function choose(district: District, remember = true) {
    setSelected(district);
    setSaved(false);
    setError(null);
    if (remember) localStorage.setItem(STORAGE_KEY, JSON.stringify([district]));
    const res = await post("/api/officials", { districtIds: [district.id] });
    if (res.error) setError(res.error);
    setOfficials(res.officials ?? []);
  }

  async function lookup(body: { zip: string } | { address: string }) {
    setBusy(true);
    setError(null);
    setChoices([]);
    try {
      const res = await post("/api/lookup", body);
      if (res.error) return setError(res.error);
      const congressional = (res.districts as District[]).filter((d) => d.district_type === "congressional");
      if (congressional.length === 0) return setError("We don't have district data for that location yet.");
      setChoices(congressional);
      await choose(congressional[0]);
    } finally {
      setBusy(false);
    }
  }

  function forget() {
    localStorage.removeItem(STORAGE_KEY);
    setSelected(null);
    setChoices([]);
    setOfficials([]);
  }

  return (
    <div className="space-y-6">
      <div role="tablist" className="flex flex-wrap gap-2">
        {(
          [
            ["zip", "Voting ZIP code"],
            ["pick", "Pick state and district"],
            ["address", "Exact address"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={`rounded-full border px-3 py-1 text-sm ${
              mode === value
                ? "border-foreground bg-foreground text-background"
                : "border-black/20 dark:border-white/25"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "zip" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void lookup({ zip: String(new FormData(e.currentTarget).get("zip") ?? "") });
          }}
        >
          <label htmlFor="zip" className="block text-sm">
            The ZIP code where you&apos;re registered to vote
          </label>
          <div className="flex max-w-sm gap-2">
            <input
              id="zip"
              name="zip"
              inputMode="numeric"
              autoComplete="off"
              pattern="\d{5}"
              maxLength={5}
              required
              className={inputClass}
            />
            <button className={buttonClass} disabled={busy}>
              Look up
            </button>
          </div>
        </form>
      )}

      {mode === "pick" && <DistrictPicker onPick={(d) => void choose(d)} />}

      {mode === "address" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void lookup({ address: String(new FormData(e.currentTarget).get("address") ?? "") });
          }}
        >
          <label htmlFor="address" className="block text-sm">
            Your registered voting address
          </label>
          <div className="flex max-w-xl gap-2">
            <input
              id="address"
              name="address"
              autoComplete="off"
              placeholder="123 Main St, Springfield, IL 62701"
              required
              className={inputClass}
            />
            <button className={buttonClass} disabled={busy}>
              Look up
            </button>
          </div>
          <p className="text-sm text-black/60 dark:text-white/60">
            We send the address to the U.S. Census Bureau&apos;s geocoder to find your district,
            then discard it. It is never saved or logged.
          </p>
        </form>
      )}

      {error && <p className="text-red-700 dark:text-red-400">{error}</p>}

      {choices.length > 1 && (
        <div className="rounded-lg border border-black/10 p-4 dark:border-white/15">
          <p className="mb-2 text-sm">
            This ZIP code covers more than one district. Pick yours, or use your exact address
            for a precise match.
          </p>
          <div className="flex flex-wrap gap-2">
            {choices.map((d) => (
              <button
                key={d.id}
                onClick={() => void choose(d)}
                className={`rounded-full border px-3 py-1 text-sm ${
                  selected?.id === d.id ? "border-foreground font-medium" : "border-black/20 dark:border-white/25"
                }`}
              >
                {d.code}
              </button>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-medium">Your officials for {selected.name}</h2>
            <button onClick={forget} className="text-sm underline">
              Forget this district
            </button>
            {signedIn && (
              <button
                className="text-sm underline disabled:opacity-50"
                disabled={saving}
                onClick={() =>
                  startSaving(async () => {
                    await saveDistricts([selected.id]);
                    setSaved(true);
                  })
                }
              >
                {saved ? "Saved to your account" : "Save to my account"}
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {officials.map((o) => (
              <OfficialCard key={o.term_id} official={o} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function DistrictPicker({ onPick }: { onPick: (district: District) => void }) {
  const [state, setState] = useState("");
  const [districts, setDistricts] = useState<District[]>([]);

  useEffect(() => {
    if (!state) return;
    let cancelled = false;
    fetch(`/api/districts?state=${state}`)
      .then((r) => r.json())
      .then((res) => {
        if (!cancelled) setDistricts((res.districts ?? []).filter((d: District) => d.district_type === "congressional"));
      });
    return () => {
      cancelled = true;
    };
  }, [state]);

  return (
    <div className="flex max-w-xl flex-wrap gap-2">
      <label className="sr-only" htmlFor="state">
        State
      </label>
      <select
        id="state"
        value={state}
        onChange={(e) => {
          setDistricts([]);
          setState(e.target.value);
        }}
        className={inputClass}
      >
        <option value="">Choose a state</option>
        {STATES.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="district">
        District
      </label>
      <select
        id="district"
        disabled={districts.length === 0}
        defaultValue=""
        key={state}
        onChange={(e) => {
          const district = districts.find((d) => d.id === Number(e.target.value));
          if (district) onPick(district);
        }}
        className={inputClass}
      >
        <option value="">Choose a district</option>
        {districts.map((d) => (
          <option key={d.id} value={d.id}>
            {d.code.endsWith("-AL") ? "At large" : `District ${Number(d.code.split("-")[1])}`}
          </option>
        ))}
      </select>
    </div>
  );
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({ error: "Something went wrong. Try again." }));
}
