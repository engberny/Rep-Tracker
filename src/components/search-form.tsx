export function SearchForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form action="/search" className="flex max-w-xl gap-2" role="search">
      <label htmlFor="q" className="sr-only">
        Search officials and bills
      </label>
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Search a name or a bill, e.g. H.R. 1"
        className="min-w-0 flex-1 rounded-md border border-black/20 bg-transparent px-3 py-2 dark:border-white/25"
      />
      <button
        type="submit"
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background"
      >
        Search
      </button>
    </form>
  );
}
