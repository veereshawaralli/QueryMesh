import type { Entry } from "./saved.ts";

export const scope = "https://www.googleapis.com/auth/drive.appdata";
export const limits = { saved: 100, history: 25 };
export type Kind = keyof typeof limits;
type RecordItem = Entry & { uid: string; at: number };
export type Shelf = {
  items: RecordItem[];
  pending: string[];
  remove: string[];
  clearBefore: number;
};
export const empty = (): Shelf => ({
  items: [],
  pending: [],
  remove: [],
  clearBefore: 0,
});
const endpoint = "https://www.googleapis.com/drive/v3/files";
type FileRow = { id: string; data: RecordItem };
const valid = (e: RecordItem) =>
  typeof e?.q === "string" &&
  e.q.length <= 2048 &&
  typeof e.href === "string" &&
  e.href.startsWith("/?q=") &&
  e.href.length <= 8192 &&
  typeof e.uid === "string" &&
  /^[a-zA-Z0-9-]{1,80}$/.test(e.uid) &&
  Number.isSafeInteger(e.at) &&
  e.at > 0;

export function add(
  s: Shelf,
  entry: Entry,
  kind: Kind,
  at = Date.now(),
): Shelf {
  const item = { q: entry.q, href: entry.href, uid: crypto.randomUUID(), at };
  const items = [item, ...s.items.filter((x) => x.href !== item.href)].slice(
    0,
    limits[kind],
  );
  return {
    ...s,
    items,
    pending: [
      item.uid,
      ...s.pending.filter((uid) => items.some((x) => x.uid === uid)),
    ],
  };
}
export function drop(s: Shelf, href: string): Shelf {
  const ids = s.items.filter((x) => x.href === href).map((x) => x.uid);
  return {
    ...s,
    items: s.items.filter((x) => x.href !== href),
    pending: s.pending.filter((id) => !ids.includes(id)),
    remove: [...s.remove, ...ids],
  };
}
export function clearHistory(): Shelf {
  return { ...empty(), clearBefore: Date.now() };
}
export function decode(raw: string): Shelf {
  const s = JSON.parse(raw);
  if (
    !Array.isArray(s?.items) ||
    !s.items.every(valid) ||
    !Array.isArray(s.pending) ||
    !Array.isArray(s.remove) ||
    !Number.isSafeInteger(s.clearBefore)
  )
    throw Error("Storage error");
  return s;
}

// Each entry is independent. A device only publishes its pending additions,
// never its cached copy of a record removed on another device.
export function plan(s: Shelf, remote: FileRow[], kind: Kind) {
  const candidates = remote.filter(
    (x) => !s.remove.includes(x.data.uid) && x.data.at > s.clearBefore,
  );
  const seen = new Set(candidates.map((x) => x.data.uid));
  const local = s.items.filter(
    (x) => s.pending.includes(x.uid) && !seen.has(x.uid),
  );
  const all = [...candidates, ...local.map((data) => ({ id: "", data }))].sort(
    (a, b) =>
      b.data.at - a.data.at ||
      a.data.uid.localeCompare(b.data.uid) ||
      a.id.localeCompare(b.id),
  );
  const byLink = new Map<string, FileRow>();
  for (const row of all) {
    if (!byLink.has(row.data.href)) byLink.set(row.data.href, row);
    if (byLink.size === limits[kind]) break;
  }
  const keep = [...byLink.values()];
  const ids = new Set(keep.map((r) => r.id));
  return {
    items: keep.map((r) => r.data),
    create: keep.filter((r) => !r.id).map((r) => r.data),
    remove: remote.filter((r) => !ids.has(r.id)).map((r) => r.id),
  };
}

export class DriveError extends Error {
  constructor(publicStatus: number) {
    super(String(publicStatus));
  }
}
export async function syncShelf(
  token: string,
  kind: Kind,
  s: Shelf,
  signal: AbortSignal,
): Promise<Shelf> {
  const name = "querymesh-" + kind + "-v1.json";
  async function request(path: string, method = "GET", body?: object) {
    const r = await fetch(endpoint + path, {
      method,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok && !(method === "DELETE" && r.status === 404))
      throw new DriveError(r.status);
    return r;
  }
  const rows: FileRow[] = [];
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    q: "trashed = false and name = '" + name + "'",
    pageSize: "100",
    fields: "nextPageToken,incompleteSearch,files(id,name,description)",
  });
  do {
    const page = await (await request("?" + params)).json();
    if (!Array.isArray(page.files) || page.incompleteSearch)
      throw Error("Incomplete listing");
    for (const file of page.files) {
      if (file.name !== name || !file.id || !/^[a-zA-Z0-9_-]+$/.test(file.id))
        throw Error("Unexpected file");
      const data = JSON.parse(file.description);
      if (!valid(data)) throw Error("Invalid record");
      rows.push({ id: file.id, data });
    }
    if (!page.nextPageToken) break;
    params.set("pageToken", page.nextPageToken);
  } while (true);
  const work = plan(s, rows, kind);
  // Write new records before retiring older versions. Retries deduplicate by UID.
  async function batch<T>(items: T[], task: (item: T) => Promise<Response>) {
    for (let i = 0; i < items.length; i += 4)
      await Promise.all(items.slice(i, i + 4).map(task));
  }
  await batch(work.create, (data) =>
    request("?fields=id", "POST", {
      name,
      parents: ["appDataFolder"],
      mimeType: "application/json",
      description: JSON.stringify(data),
    }),
  );
  await batch(work.remove, (id) => request("/" + id, "DELETE"));
  return { ...empty(), items: work.items };
}
