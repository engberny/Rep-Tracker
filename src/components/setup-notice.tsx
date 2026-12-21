export function SetupNotice() {
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      The database isn&apos;t connected yet. Copy <code>.env.example</code> to{" "}
      <code>.env.local</code> and add your Supabase URL and publishable key. See the README
      for setup steps.
    </div>
  );
}
