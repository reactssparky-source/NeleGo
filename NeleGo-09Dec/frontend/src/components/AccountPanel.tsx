import { tr } from "../i18n";
import { useEffect, useState, type FormEvent } from "react";
import type { Destination } from "../types/destination";
type User = { displayName: string; email: string; homeDistrict: string | null };
export default function AccountPanel({
  places,
  onChange,
}: {
  places: Destination[];
  onChange: () => Promise<void>;
}) {
  const [user, setUser] = useState<User | null>(null),
    [mode, setMode] = useState<"login" | "register">("login"),
    [busy, setBusy] = useState(true),
    [message, setMessage] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/auth/session", { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!c.signal.aborted) setUser(d.user);
      })
      .catch(() => {
        if (!c.signal.aborted) setMessage("Couldn’t check your account. Try again.");
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, []);
  async function send(action: string, values: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/auth/" + action, {
        method: action === "me" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error || "The account request failed.");
      setUser(result.user);
      if (action !== "me") window.dispatchEvent(new Event("nelego-account-changed"));
      setMessage(
        action === "logout"
          ? tr("Signed out.")
          : action === "me"
            ? tr("Profile saved.")
            : tr("Your saved places are ready."),
      );
      await onChange();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    if (user)
      void send("me", { displayName: form.displayName, homeDistrict: form.homeDistrict || null });
    else void send(mode, form);
  }
  const districts = Array.from(
    new Map(places.map((p) => [p.districtId, p.district])).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <details className="account-panel">
      <summary>
        {user
          ? tr("Your account · ") + user.displayName
          : tr("Sign in to keep places across devices")}
      </summary>
      <form className="tour-fields" onSubmit={submit} key={user?.email || mode}>
        {(user || mode === "register") && (
          <label>
            {" "}
            {tr("Name")}{" "}
            <input
              autoComplete="name"
              name="displayName"
              required
              maxLength={60}
              defaultValue={user?.displayName}
            />
          </label>
        )}
        {user ? (
          <label>
            {" "}
            {tr("Home district")}{" "}
            <select name="homeDistrict" defaultValue={user.homeDistrict || ""}>
              <option value="">{tr("Unspecified")}</option>
              {districts.map(([id, n]) => (
                <option key={id} value={id}>
                  {tr(n)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label>
              {" "}
              {tr("Email")}{" "}
              <input type="email" autoComplete="email" name="email" required maxLength={254} />
            </label>
            <label>
              {mode === "register" ? tr("Password (at least 15 characters)") : tr("Password")}
              <input
                type="password"
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={mode === "register" ? 15 : 1}
                maxLength={256}
                required
              />
            </label>
          </>
        )}
        <button className="button dark" disabled={busy}>
          {user ? tr("Save profile") : mode === "login" ? tr("Sign in") : tr("Create account")}
        </button>
      </form>
      {user ? (
        <button className="text-button" disabled={busy} onClick={() => send("logout", {})}>
          {" "}
          {tr("Sign out")}{" "}
        </button>
      ) : (
        <button
          className="text-button"
          disabled={busy}
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setMessage("");
          }}
        >
          {mode === "login" ? tr("Create a new account") : tr("Use an existing account")}
        </button>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
