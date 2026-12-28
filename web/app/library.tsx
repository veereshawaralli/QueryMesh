import { useRef, useState, useEffect } from "react";
import { safe, recent, type Entry } from "./saved";
type Google = {
  accounts: {
    oauth2: {
      initTokenClient: (o: {
        client_id: string;
        scope: string;
        error_callback: (error: { type: string }) => void;
        callback: (v: { access_token?: string }) => void;
      }) => { requestAccessToken: () => void };
    };
  };
};
const google = () => (window as Window & { google?: Google }).google;

export default function Library({
  query,
  href,
  result,
}: {
  query: string;
  href: string;
  result?: Entry;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [profile, setProfile] = useState({ name: "Guest", sub: "guest" });
  const [message, say] = useState("");
  const [id, setId] = useState("");
  const [auth, setAuth] = useState<"loading" | "ready" | "failed" | "pending">(
    "loading",
  );
  const [authError, setAuthError] = useState("");
  const [attempt, retry] = useState(0);
  const account = useRef<HTMLDialogElement>(null);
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
  // Prepare the popup before the click so it keeps the user's activation.
  useEffect(() => {
    const ctrl = new AbortController();
    let tag: HTMLScriptElement | undefined;
    const fail = () => {
      if (!ctrl.signal.aborted) setAuth("failed");
    };
    const timer = setTimeout(fail, 15000);
    function ready() {
      clearTimeout(timer);
      if (!ctrl.signal.aborted)
        setAuth(google()?.accounts?.oauth2 ? "ready" : "failed");
    }
    async function prepare() {
      try {
        const response = await fetch("/api/config", { signal: ctrl.signal });
        const { clientId } = await response.json();
        if (ctrl.signal.aborted) return;
        if (!response.ok || !clientId) return fail();
        setId(clientId);
        if (google()?.accounts?.oauth2) return ready();
        tag = document.createElement("script");
        tag.src = "https://accounts.google.com/gsi/client";
        tag.async = true;
        tag.onload = ready;
        tag.onerror = fail;
        document.head.appendChild(tag);
      } catch {
        fail();
      }
    }
    prepare();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
      tag?.remove();
    };
  }, [attempt]);
  function login() {
    setAuthError("");
    if (auth === "failed" || !google()?.accounts?.oauth2) {
      setAuth("loading");
      setAuthError("Reconnecting to Google. Select Sign in when ready.");
      retry((n) => n + 1);
      return;
    }
    setAuth("pending");
    try {
      google()
        ?.accounts.oauth2.initTokenClient({
          client_id: id,
          scope: "openid profile",
          error_callback: ({ type }) => {
            setAuth("ready");
            if (type !== "popup_closed")
              setAuthError("Allow pop-ups for QueryMesh and try again.");
          },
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
              setAuthError("Could not sign in. Please try again.");
            } finally {
              setAuth("ready");
            }
          },
        })
        .requestAccessToken();
    } catch {
      setAuth("failed");
      setAuthError("Google sign-in is unavailable. Select Sign in to retry.");
    }
  }
  const marked = saved.some((e) => e.href === href);
  const savedResult = saved.some((e) => e.href === result?.href);
  function bookmark(entry: Entry, exists: boolean) {
    save(
      "saved",
      exists
        ? saved.filter((e) => e.href !== entry.href)
        : recent(saved, entry, 100),
    );
  }
  return (
    <>
      <button
        aria-label="Saved searches"
        title="Saved searches"
        onClick={() => modal.current?.showModal()}
      >
        <svg
          width="19"
          height="21"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.7"
          fill={marked || savedResult ? "currentColor" : "none"}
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
          {message && <p role="alert">{message}</p>}
          {query && (
            <div className="bookmarkActions">
              <button
                className="saveAction"
                onClick={() => bookmark({ q: query, href }, marked)}
              >
                {marked ? "Remove saved search" : "Bookmark this search"}
              </button>
              {result && (
                <button
                  className="saveAction"
                  onClick={() => bookmark(result, savedResult)}
                >
                  {savedResult ? "Remove saved result" : "Bookmark this result"}
                </button>
              )}
            </div>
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
      {profile.sub === "guest" ? (
        <button
          className="googleSignIn"
          aria-label="Sign in with Google"
          disabled={auth === "loading" || auth === "pending"}
          aria-busy={auth === "loading" || auth === "pending"}
          onClick={login}
          title={
            auth === "failed"
              ? "Google is unavailable. Click to reconnect."
              : "Sign in with Google"
          }
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
            <path
              fill="#4285F4"
              d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.71-1.58 2.69-3.9 2.69-6.62Z"
            />
            <path
              fill="#34A853"
              d="M9 18c2.43 0 4.47-.81 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86a5.4 5.4 0 0 1-5.08-3.73H.91v2.33A9 9 0 0 0 9 18Z"
            />
            <path
              fill="#FBBC05"
              d="M3.92 10.69a5.42 5.42 0 0 1 0-3.38V4.98H.91a9 9 0 0 0 0 8.04Z"
            />
            <path
              fill="#EA4335"
              d="M9 3.58c1.32 0 2.51.45 3.44 1.34l2.58-2.58A8.66 8.66 0 0 0 9 0 9 9 0 0 0 .91 4.98l3.01 2.33A5.4 5.4 0 0 1 9 3.58Z"
            />
          </svg>
          <span>
            {auth === "pending" ? (
              "Signing in"
            ) : (
              <>
                Sign in<span className="provider"> with Google</span>
              </>
            )}
          </span>
        </button>
      ) : (
        <button
          className="profileButton"
          aria-label={"Account for " + profile.name}
          onClick={() => account.current?.showModal()}
        >
          {profile.name.slice(0, 1).toUpperCase()}
        </button>
      )}
      {authError && (
        <button
          className="authNotice"
          role="alert"
          onClick={() => setAuthError("")}
        >
          {authError} ×
        </button>
      )}
      <dialog
        ref={account}
        aria-label="Google account"
        onClick={(e) => {
          if (e.target === account.current) account.current.close();
        }}
      >
        <section className="library">
          <div className="row">
            <h2>{profile.name}</h2>
            <button
              aria-label="Close account"
              onClick={() => account.current?.close()}
            >
              ✕
            </button>
          </div>
          <p>Signed in with Google. Saved searches stay in this browser.</p>
          <button
            className="saveAction"
            onClick={() => {
              account.current?.close();
              setProfile({ name: "Guest", sub: "guest" });
            }}
          >
            Sign out
          </button>
        </section>
      </dialog>
    </>
  );
}
