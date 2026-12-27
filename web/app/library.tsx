import { useRef, useState, useEffect } from "react";
import { safe, recent, type Entry } from "./saved";
type Google = {
  accounts: {
    oauth2: {
      initTokenClient: (o: {
        client_id: string;
        scope: string;
        callback: (v: { access_token?: string }) => void;
      }) => { requestAccessToken: () => void };
    };
  };
};
const google = () => (window as Window & { google?: Google }).google;

export default function Library({
  query,
  href,
}: {
  query: string;
  href: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [profile, setProfile] = useState({ name: "Guest", sub: "guest" });
  const [message, say] = useState("");
  const [id, setId] = useState("");
  const [ready, enable] = useState(false);
  const [saved, setSaved] = useState<Entry[]>([]);
  const [history, setHistory] = useState<Entry[]>([]);
  const [track, toggle] = useState(false);
  const key = "qm.v2." + profile.sub + ".";
  function save(type: string, data: Entry[]) {
    try {
      localStorage.setItem(key + type, JSON.stringify(data));
      (type === "saved" ? setSaved : setHistory)(data);
    } catch {
      say("Browser storage is disabled.");
    }
  }
  useEffect(() => {
    try {
      setSaved(safe(localStorage.getItem(key + "saved")));
      setHistory(safe(localStorage.getItem(key + "history")));
      toggle(localStorage.getItem(key + "remember") === "yes");
    } catch {
      say("Browser storage is disabled.");
    }
  }, [key]);
  useEffect(() => {
    if (!query) return;
    try {
      if (localStorage.getItem(key + "remember") === "yes")
        save(
          "history",
          recent(
            safe(localStorage.getItem(key + "history")),
            { q: query, href },
            25,
          ),
        );
    } catch {}
  }, [query, href, key]);
  async function show() {
    modal.current?.showModal();
    if (id) return;
    try {
      const { clientId } = await fetch("/api/config").then((r) => r.json());
      if (!clientId) return;
      setId(clientId);
      const tag = document.createElement("script");
      tag.src = "https://accounts.google.com/gsi/client";
      tag.onload = () => enable(true);
      tag.onerror = () => say("Google sign-in is unavailable.");
      document.head.appendChild(tag);
    } catch {}
  }
  function login() {
    google()
      ?.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: "openid profile",
        callback: async (res) => {
          try {
            if (!res.access_token) throw Error();
            const r = await fetch(
              "https://openidconnect.googleapis.com/v1/userinfo",
              {
                headers: { Authorization: "Bearer " + res.access_token },
                cache: "no-store",
              },
            );
            if (!r.ok) throw Error();
            const u = await r.json();
            if (typeof u.sub !== "string" || !u.sub) throw Error();
            setProfile({ name: u.name || "Google user", sub: u.sub });
            say("");
          } catch {
            say("Could not sign in. You can still use guest mode.");
          }
        },
      })
      .requestAccessToken();
  }
  const marked = saved.some((e) => e.href === href);
  return (
    <>
      <button aria-label="Saved searches" title="Saved searches" onClick={show}>
        <svg
          width="19"
          height="21"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.7"
          fill={marked ? "currentColor" : "none"}
        >
          <path d="M5 4q0-2 2-2h10q2 0 2 2v18l-7-5-7 5Z" />
        </svg>
      </button>
      <dialog
        aria-labelledby="savedtitle"
        ref={modal}
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <section className="library">
          <div className="row">
            <h2 id="savedtitle">Saved searches</h2>
            <button
              onClick={() => modal.current?.close()}
              aria-label="Close saved searches"
            >
              ✕
            </button>
          </div>
          <p>{profile.name} · Stored only in this browser</p>
          {profile.sub !== "guest" ? (
            <button onClick={() => setProfile({ name: "Guest", sub: "guest" })}>
              Sign out
            </button>
          ) : (
            id && (
              <button onClick={login} disabled={!ready}>
                Continue with Google
              </button>
            )
          )}
          {message && <p role="alert">{message}</p>}
          {query && (
            <button
              className="saveAction"
              onClick={() =>
                save(
                  "saved",
                  marked
                    ? saved.filter((e) => e.href !== href)
                    : recent(saved, { q: query, href }, 100),
                )
              }
            >
              {marked ? "Remove bookmark" : "Bookmark this search"}
            </button>
          )}
          {saved.length === 0 && (
            <p>Open a result page, then use this menu to bookmark it.</p>
          )}
          {saved.map((e) => (
            <div className="row" key={e.href}>
              <a href={e.href}>{e.q}</a>
              <button
                onClick={() =>
                  save(
                    "saved",
                    saved.filter((x) => x.href !== e.href),
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
          <label>
            <input
              type="checkbox"
              checked={track}
              onChange={(e) => {
                try {
                  localStorage.setItem(
                    key + "remember",
                    e.target.checked ? "yes" : "no",
                  );
                  toggle(e.target.checked);
                } catch {
                  say("Storage unavailable.");
                }
              }}
            />{" "}
            Remember my last 25 searches
          </label>
          {history.length > 0 && (
            <>
              <div className="row">
                <strong>Recent</strong>
                <button onClick={() => save("history", [])}>
                  Clear history
                </button>
              </div>
              {history.map((e) => (
                <div key={e.href}>
                  <a href={e.href}>{e.q}</a>
                </div>
              ))}
            </>
          )}
        </section>
      </dialog>
    </>
  );
}
