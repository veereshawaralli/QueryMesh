import { useRef, useState, useEffect } from "react";
import type { Entry } from "./saved";
import { scope as driveScope } from "./drive";
import useLibrary from "./use-library";
type Google = {
  accounts: {
    oauth2: {
      initTokenClient: (o: {
        client_id: string;
        scope: string;
        login_hint?: string;
        error_callback: (error: { type: string }) => void;
        callback: (v: { access_token?: string; scope?: string }) => void;
      }) => { requestAccessToken: () => void };
    };
  };
};
const google = () => (window as Window & { google?: Google }).google;

export function useAccount(query: string, href: string) {
  const [profile, setProfile] = useState({ name: "Guest", sub: "guest" });
  const [token, setToken] = useState("");
  const shelf = useLibrary(profile.sub, token, query, href);
  return { profile, setProfile, setToken, shelf };
}

export default function Library({
  accountState,
  query,
  href,
  result,
}: {
  accountState: ReturnType<typeof useAccount>;
  query: string;
  href: string;
  result?: Entry;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const { profile, setProfile, setToken, shelf } = accountState;
  const generation = useRef(0);
  const {
    saved,
    history,
    track,
    include,
    enabled,
    active,
    status,
    message,
    say,
    settings,
    refresh,
    bookmark,
    clear,
  } = shelf;
  const [id, setId] = useState("");
  const [auth, setAuth] = useState<"loading" | "ready" | "failed" | "pending">(
    "loading",
  );
  const [authError, setAuthError] = useState("");
  const [attempt, retry] = useState(0);
  const account = useRef<HTMLDialogElement>(null);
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
  function login(connect = false) {
    const request = ++generation.current;
    say("");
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
          scope: connect ? "openid profile " + driveScope : "openid profile",
          login_hint: connect ? profile.sub : undefined,
          error_callback: ({ type }) => {
            if (request !== generation.current) return;
            setAuth("ready");
            if (type !== "popup_closed")
              (connect ? say : setAuthError)(
                "Allow pop-ups for QueryMesh and try again.",
              );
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
              if (request !== generation.current) return;
              if (u.sub === "guest") throw Error();
              const allowed = res.scope?.split(/\s+/).includes(driveScope);
              if (connect) {
                if (u.sub !== profile.sub)
                  return say(
                    "Choose the same Google account you used to sign in.",
                  );
                if (!allowed)
                  return say(
                    "Drive permission was not granted. Your changes stay on this device.",
                  );
                settings("sync", true);
                refresh();
              }
              setToken(allowed ? res.access_token : "");
              setProfile({ name: u.name || "Google user", sub: u.sub });
              say("");
            } catch {
              if (request === generation.current) {
                if (connect) say("Could not connect Google Drive. Try again.");
                else setAuthError("Could not sign in. Please try again.");
              }
            } finally {
              if (request === generation.current) setAuth("ready");
            }
          },
        })
        .requestAccessToken();
    } catch {
      setAuth(connect ? "ready" : "failed");
      (connect ? say : setAuthError)(
        "Google sign-in is unavailable. Try again.",
      );
    }
  }
  const marked = saved.some((e) => e.href === href);
  const savedResult = saved.some((e) => e.href === result?.href);
  function open(e: React.MouseEvent<HTMLAnchorElement>, entry: Entry) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    e.preventDefault();
    modal.current?.close();
    window.history.pushState(null, "", entry.href);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  const needsLogin = enabled && (!active || status === "Reconnect");
  const controls = profile.sub !== "guest" && (
    <div className="syncBox">
      <div className="row">
        <strong>Cloud sync</strong>
        <span role="status">
          {needsLogin ? "Reconnect" : active ? status : "Off"}
        </span>
      </div>
      <p>
        {enabled
          ? "Bookmarks sync through QueryMesh’s private Google Drive folder."
          : "Sync this profile’s existing and future bookmarks across devices using private Google Drive app data."}
      </p>
      <label>
        <input
          type="checkbox"
          checked={include && track}
          onChange={(e) => {
            if (e.target.checked) settings("remember", true);
            settings("include", e.target.checked);
          }}
        />
        Remember and sync my last 25 searches
      </label>
      {track && !include && <p>History is saved only in this browser.</p>}
      {enabled && (
        <p>
          Turning sync off keeps existing cloud copies.
          {include && track
            ? " Clear history removes synced searches across devices."
            : ""}
        </p>
      )}
      {status === "Drive unavailable" && (
        <p role="alert">
          Drive access is unavailable. Check the Drive API and account
          permissions. Changes remain on this device.
        </p>
      )}
      {status === "Sync paused" && (
        <p role="alert">Changes are saved here. Sync will retry when online.</p>
      )}
      {needsLogin && <p>Reconnect this account to resume updates.</p>}
      <div className="bookmarkActions">
        {!enabled || needsLogin ? (
          <button
            className="saveAction"
            disabled={auth === "pending"}
            onClick={() => login(true)}
          >
            {auth === "pending"
              ? "Connecting…"
              : needsLogin
                ? "Reconnect Google"
                : "Enable cloud sync"}
          </button>
        ) : (
          <button
            className="saveAction"
            disabled={status === "Syncing…"}
            onClick={refresh}
          >
            Sync now
          </button>
        )}
        {enabled && (
          <button
            disabled={auth === "pending"}
            onClick={() => {
              settings("sync", false);
              setToken("");
              say("");
            }}
          >
            Turn off sync
          </button>
        )}
      </div>
    </div>
  );
  return (
    <>
      <button
        aria-label="Saved searches"
        title="Saved searches"
        onClick={() => {
          modal.current?.showModal();
          if (active && status === "Synced") refresh();
        }}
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
        <span className="savedLabel">Saved</span>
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
          <p>
            {profile.name}
            {!enabled && " · Stored only in this browser"}
          </p>
          {controls}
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
              <a href={e.href} onClick={(event) => open(event, e)}>
                {e.q}
              </a>
              <button onClick={() => bookmark(e, true)}>Remove</button>
            </div>
          ))}
          <label>
            <input
              type="checkbox"
              checked={track}
              onChange={(e) => {
                settings("remember", e.target.checked);
                if (!e.target.checked) settings("include", false);
              }}
            />{" "}
            Remember my last 25 searches
          </label>
          {history.length > 0 && (
            <>
              <div className="row">
                <strong>Recent</strong>
                <button onClick={clear}>Clear history</button>
              </div>
              {history.map((e) => (
                <div key={e.href}>
                  <a href={e.href} onClick={(event) => open(event, e)}>
                    {e.q}
                  </a>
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
          onClick={() => login()}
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
          {controls}
          {message && <p role="alert">{message}</p>}
          <button
            className="saveAction"
            onClick={() => {
              account.current?.close();
              generation.current++;
              setToken("");
              setAuth("ready");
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
