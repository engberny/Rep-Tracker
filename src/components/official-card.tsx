import Link from "next/link";

import type { Officeholder } from "@/lib/types";

export function OfficialCard({ official }: { official: Officeholder }) {
  const where =
    official.district_type === "congressional"
      ? official.district_code
      : official.district_type === "statewide"
        ? official.state_code
        : official.jurisdiction_name;
  return (
    <Link
      href={`/officials/${official.person_id}`}
      className="flex items-center gap-4 rounded-lg border border-black/10 p-3 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
    >
      <Avatar name={official.full_name} src={official.photo_url} />
      <div className="min-w-0">
        <p className="font-medium">{official.full_name}</p>
        <p className="text-sm text-black/60 dark:text-white/60">
          {official.title}
          {where ? ` · ${where}` : ""}
          {official.party ? ` · ${official.party}` : ""}
        </p>
      </div>
    </Link>
  );
}

export function Avatar({ name, src, size = 56 }: { name: string; src: string | null; size?: number }) {
  if (!src) {
    return (
      <div
        className="flex shrink-0 items-center justify-center rounded-full bg-black/10 font-medium dark:bg-white/15"
        style={{ width: size, height: size }}
        aria-hidden
      >
        {name.slice(0, 1)}
      </div>
    );
  }
  return (
    // Plain img: official portraits are already sized, and this avoids
    // Vercel image optimization limits on the free tier.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className="shrink-0 rounded-full bg-black/10 object-cover"
      style={{ width: size, height: size }}
    />
  );
}
