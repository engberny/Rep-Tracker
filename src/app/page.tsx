import Link from "next/link";

import { SearchForm } from "@/components/search-form";

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="text-3xl font-semibold sm:text-4xl">Know who represents you.</h1>
        <p className="max-w-2xl text-lg text-black/70 dark:text-white/70">
          See how your officials vote, which bills they sponsor, and who funds their
          campaigns. No account needed.
        </p>
        <SearchForm />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/find"
          className="rounded-lg border border-black/10 p-5 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
        >
          <h2 className="text-lg font-medium">Find my officials</h2>
          <p className="mt-1 text-black/60 dark:text-white/60">
            Use the ZIP code where you vote, or pick your state and district. Your address
            is optional and never saved.
          </p>
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-black/10 p-5 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
        >
          <h2 className="text-lg font-medium">Follow officials</h2>
          <p className="mt-1 text-black/60 dark:text-white/60">
            Create a free account to follow officials and keep track of your districts.
          </p>
        </Link>
      </section>
    </div>
  );
}
