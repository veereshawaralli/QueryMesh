import { useState, useEffect, useRef } from "react";
import {
  add,
  clearHistory,
  decode,
  drop,
  empty,
  syncShelf,
  DriveError,
  type Kind,
  type Shelf,
} from "./drive";
import { safe, type Entry } from "./saved";

function read(key: string, kind: Kind) {
  const raw = localStorage.getItem(key + "drive." + kind);
  if (raw !== null) return decode(raw);
  // Import existing browser entries once, keeping their original ordering.
  const initial = safe(localStorage.getItem(key + kind)).reverse();
  return initial.reduce(
    (s, e, i) => add(s, e, kind, Date.now() - initial.length + i),
    empty(),
  );
}

export default function useLibrary(
  sub: string,
  token: string,
  query: string,
  href: string,
) {
  const key = "qm.v2." + sub + ".";
  const [saved, setSaved] = useState<Shelf>(empty);
  const [history, setHistory] = useState<Shelf>(empty);
  const [track, setTrack] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [include, setInclude] = useState(false);
  const [message, say] = useState("");
  const [status, setStatus] = useState("");
  const [tick, setTick] = useState(0);
  const [owner, setOwner] = useState("");
  const loaded = owner === key;
  const active = loaded && enabled && !!token && sub !== "guest";
  const refresh = () => {
    setStatus("Syncing…");
    setTick((n) => n + 1);
  };
  const problem = () =>
    say("Cannot access this browser’s storage. Changes are paused.");
  function persist(kind: Kind, s: Shelf) {
    const field = key + "drive." + kind;
    const raw = JSON.stringify(s);
    if (localStorage.getItem(field) !== raw) localStorage.setItem(field, raw);
    localStorage.removeItem(key + kind);
    (kind === "saved" ? setSaved : setHistory)(s);
  }
  function change(kind: Kind, fn: (s: Shelf) => Shelf) {
    try {
      persist(kind, fn(read(key, kind)));
      refresh();
    } catch {
      problem();
    }
  }
  function settings(field: "remember" | "sync" | "include", value: boolean) {
    try {
      localStorage.setItem(key + field, value ? "yes" : "no");
      if (field === "remember") setTrack(value);
      if (field === "sync") setEnabled(value);
      if (field === "include") setInclude(value);
    } catch {
      problem();
    }
  }
  useEffect(() => {
    function load() {
      try {
        for (const kind of ["saved", "history"] as const)
          persist(kind, read(key, kind));
        setTrack(localStorage.getItem(key + "remember") === "yes");
        setInclude(localStorage.getItem(key + "include") === "yes");
        setEnabled(
          sub !== "guest" && localStorage.getItem(key + "sync") === "yes",
        );
        setOwner(key);
      } catch {
        setOwner("");
        problem();
      }
    }
    say("");
    setStatus("");
    load();
    function otherTab(e: StorageEvent) {
      if (e.key?.startsWith(key)) load();
    }
    window.addEventListener("storage", otherTab);
    return () => window.removeEventListener("storage", otherTab);
  }, [key]);

  // Do not attach a guest's open query to a profile on sign-in.
  const previous = useRef({ key, query: "", href: "" });
  useEffect(() => {
    const prev = previous.current;
    previous.current = { key, query, href };
    if (
      !query ||
      prev.key !== key ||
      (prev.query === query && prev.href === href)
    )
      return;
    try {
      if (localStorage.getItem(key + "remember") === "yes")
        change("history", (s) => add(s, { q: query, href }, "history"));
    } catch {
      problem();
    }
  }, [query, href, key]);

  useEffect(() => {
    if (!active) return;
    const onReturn = () => {
      if (!document.hidden) refresh();
    };
    const interval = setInterval(onReturn, 60000);
    window.addEventListener("online", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [active, key]);

  const serial = useRef(Promise.resolve());
  useEffect(() => {
    if (!active) return;
    const ctrl = new AbortController();
    const { signal } = ctrl;
    const sync = async () => {
      if (signal.aborted) return;
      try {
        for (const kind of ["saved", "history"] as const) {
          if (kind === "history" && !(include && track)) continue;
          const before = read(key, kind);
          const after = await syncShelf(token, kind, before, signal);
          if (signal.aborted) return;
          // A change in another tab must survive an in-flight response.
          if (JSON.stringify(before) !== JSON.stringify(read(key, kind))) {
            refresh();
            return;
          }
          persist(kind, after);
        }
        setStatus("Synced");
      } catch (e) {
        if (signal.aborted) return;
        setStatus(
          e instanceof DriveError && e.message === "401"
            ? "Reconnect"
            : e instanceof DriveError && e.message === "403"
              ? "Drive unavailable"
              : "Sync paused",
        );
      }
    };
    setStatus("Syncing…");
    const delay = setTimeout(() => {
      serial.current = serial.current
        .then(() =>
          navigator.locks
            ? navigator.locks.request(key + "sync", sync)
            : sync(),
        )
        .catch(() => {
          if (!signal.aborted) setStatus("Sync paused");
        });
    }, 250);
    return () => {
      clearTimeout(delay);
      ctrl.abort();
    };
  }, [key, active, token, include, track, tick]);
  return {
    saved: loaded ? saved.items : [],
    history: loaded ? history.items : [],
    track: loaded && track,
    enabled: loaded && enabled,
    include: loaded && include,
    active,
    status: active ? status : "",
    message,
    say,
    settings,
    refresh,
    bookmark: (e: Entry, exists: boolean) =>
      change("saved", (s) => (exists ? drop(s, e.href) : add(s, e, "saved"))),
    clear: () =>
      change("history", () =>
        enabled && include && track ? clearHistory() : empty(),
      ),
  };
}
