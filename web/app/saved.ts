export type Entry = { q: string; href: string };
export function recent(entries: Entry[], item: Entry, limit: number) {
  return [item, ...entries.filter((e) => e.href !== item.href)].slice(0, limit);
}
export function safe(entries: string | null): Entry[] {
  try {
    const raw = JSON.parse(entries || "[]");
    return Array.isArray(raw)
      ? raw
          .filter(
            (e) =>
              typeof e?.q === "string" &&
              typeof e.href === "string" &&
              e.href.startsWith("/?q="),
          )
          .slice(0, 100)
      : [];
  } catch {
    return [];
  }
}
