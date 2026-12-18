"use client";
import Link from "next/link";
import { useEffect, useState, FormEvent } from "react";
import { api } from "../../lib/api";
import { Brand } from "../../components/Landing";
import { Feedback } from "../../components/Feedback";
import type { components } from "../../lib/schema";

type Mode =
  | "Sign in"
  | "Register"
  | "Recover password"
  | "Reset password"
  | "Verify email"
  | "Delete account"
  | "Account";
export default function AccountPage() {
  const [mode, setMode] = useState<Mode>("Sign in");
  const [user, setUser] = useState<components["schemas"]["Account"]>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [token, setToken] = useState("");
  function go(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const fragment = new URLSearchParams(location.hash.slice(1));
      const link = fragment.get("verify") || fragment.get("reset");
      if (link) {
        setToken(link);
        history.replaceState(null, "", location.pathname);
        go(fragment.has("verify") ? "Verify email" : "Reset password");
        setBusy(false);
        return;
      }
      api
        .GET("/api/auth/me")
        .then((r) => {
          if (r.data) {
            setUser(r.data);
            go("Account");
          } else if (r.response.status !== 401)
            setError("Account service unavailable.");
        })
        .catch(() => setError("Check your connection."))
        .finally(() => setBusy(false));
    });
    return () => {
      active = false;
    };
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "");
    const password = String(form.get("password") || "");
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "Sign in" || mode === "Register") {
        const options = { body: { email, password } };
        const r =
          mode === "Sign in"
            ? await api.POST("/api/auth/login", options)
            : await api.POST("/api/auth/register", options);
        if (!r.data)
          throw new Error(
            r.response.status === 429
              ? "Too many attempts. Try again in 15 minutes."
              : mode === "Register"
                ? "Registration failed. Check your details or try signing in."
                : "Sign-in failed. Check your email and password.",
          );
        setUser(r.data);
        go("Account");
      } else if (mode === "Recover password") {
        const r = await api.POST("/api/account/recover", { body: { email } });
        if (!r.data)
          throw new Error("Recovery unavailable. Please try again later.");
        setNotice(r.data.message);
      } else if (mode === "Reset password" || mode === "Verify email") {
        const r = await api.POST("/api/account/confirm", {
          body: {
            kind: mode === "Verify email" ? "verify" : "reset",
            token,
            password: password || null,
          },
        });
        if (!r.response.ok)
          throw new Error("Link invalid or expired. Request a new one.");
        setToken("");
        go("Sign in");
        setNotice("Done. Sign in to continue.");
      } else if (action === "verify") {
        const r = await api.POST("/api/account/verify");
        if (!r.response.ok)
          throw new Error("Verification email unavailable. Try again later.");
        setNotice("Check your inbox for a verification link.");
      } else {
        const r =
          mode === "Delete account"
            ? await api.POST("/api/account/delete", { body: { password } })
            : await api.POST("/api/auth/logout");
        if (!r.response.ok)
          throw new Error(
            "Request failed. Check your credentials and try again.",
          );
        setUser(undefined);
        go("Sign in");
      }
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof TypeError)
          ? err.message
          : "Connection failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="workspace">
      <Brand />
      <section className="panel">
        <h1>{mode}</h1>
        <form key={mode} onSubmit={submit}>
          <fieldset disabled={busy}>
            {mode === "Account" ? (
              <>
                <p>{user?.email}</p>
                <Link href="/dashboard/" className="action primary">
                  Open career profile
                </Link>
                <Link href="/import/" className="action">
                  Import a resume
                </Link>
                <Link href="/interview/" className="action">
                  Career interview
                </Link>
                {!user?.verified ? (
                  <button value="verify">Send verification link</button>
                ) : (
                  <p>Email verified</p>
                )}
                <button>Sign out</button>
                <button
                  type="button"
                  className="error"
                  onClick={() => go("Delete account")}
                >
                  Delete account
                </button>
              </>
            ) : (
              <>
                {mode === "Register" && (
                  <p>
                    Save your career history once and return to edit it across
                    devices.
                  </p>
                )}
                {mode === "Delete account" && (
                  <p>
                    This permanently deletes your account and saved information.
                    Enter your password to confirm.
                  </p>
                )}
                {["Register", "Sign in", "Recover password"].includes(mode) && (
                  <label>
                    Email address
                    <input
                      required
                      type="email"
                      name="email"
                      autoComplete="email"
                    />
                  </label>
                )}
                {!["Recover password", "Verify email"].includes(mode) && (
                  <label>
                    {mode === "Reset password" ? "New password" : "Password"}
                    <input
                      name="password"
                      type="password"
                      minLength={12}
                      maxLength={128}
                      required
                      autoComplete={
                        mode === "Register" || mode === "Reset password"
                          ? "new-password"
                          : "current-password"
                      }
                    />
                    <small>12 to 128 characters</small>
                  </label>
                )}
                <button className="primary">{mode}</button>
                {mode === "Sign in" ? (
                  <>
                    <button type="button" onClick={() => go("Register")}>
                      Create account
                    </button>
                    <button
                      type="button"
                      onClick={() => go("Recover password")}
                    >
                      Forgot password?
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => go(user ? "Account" : "Sign in")}
                  >
                    Back
                  </button>
                )}
              </>
            )}
          </fieldset>
        </form>
        <Feedback busy={busy} error={error} />
        <p role="status">{notice}</p>
      </section>
    </main>
  );
}
