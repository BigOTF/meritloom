"use client";
import Link from "next/link";
import { useEffect, useState, FormEvent } from "react";
import { Eye, EyeOff, Check, Download } from "lucide-react";
import { api } from "../../lib/api";
import { Brand } from "../../components/Landing";
import { Feedback } from "../../components/Feedback";
import type { components } from "../../lib/schema";

type Mode = "Sign in" | "Register" | "Delete account" | "Account";
const rules: [string, RegExp][] = [
  ["8+ characters", /^.{8,}$/u],
  ["Uppercase", /[A-Z]/],
  ["Lowercase", /[a-z]/],
  ["Number", /[0-9]/],
  ["Symbol", /[^A-Za-z0-9\s]/],
];
export default function AccountPage() {
  const [mode, setMode] = useState<Mode>("Sign in");
  const [user, setUser] = useState<components["schemas"]["Account"]>();
  const [task, setTask] = useState("Checking your session…");
  const busy = !!task;
  const [error, setError] = useState("");
  const [password, write] = useState("");
  const [visible, show] = useState(false);
  const [resume, setResume] = useState("");
  const signup = mode === "Register";
  const valid = rules.every(([, rule]) => rule.test(password));
  const strength =
    !valid ||
    new Set(password).size < 6 ||
    /password|qwerty|123456/i.test(password)
      ? "Weak"
      : password.length >= 15 && new Set(password).size >= 10
        ? "Strong"
        : "Fair";
  function go(next: Mode) {
    setMode(next);
    setError("");
    write("");
    show(false);
  }
  useEffect(() => {
    let active = true;
    api
      .GET("/api/auth/me")
      .then((r) => {
        if (!active) return;
        const params = new URLSearchParams(location.hash.slice(1));
        const doc = params.get("doc");
        const version = params.get("version");
        if (
          doc &&
          /^[a-f0-9-]{36}$/i.test(doc) &&
          version &&
          /^\d+$/.test(version)
        )
          setResume("/api/documents/" + doc + "/export/");
        if (r.data) {
          setUser(r.data);
          if (!r.data.guest) go("Account");
        } else if (r.response.status !== 401)
          setError("Account service unavailable.");
        if (params.has("register") && (!r.data || r.data.guest)) go("Register");
      })
      .catch(() => setError("Check your connection."))
      .finally(() => setTask(""));
    return () => {
      active = false;
    };
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setTask(
      signup
        ? "Creating your account…"
        : mode === "Sign in"
          ? "Signing in…"
          : mode === "Delete account"
            ? "Deleting your account…"
            : "Signing out…",
    );
    setError("");
    try {
      if (signup || mode === "Sign in") {
        const options = { body: { email, password } };
        const r = signup
          ? await api.POST("/api/auth/register", options)
          : await api.POST("/api/auth/login", options);
        if (!r.data) {
          setError(
            r.response.status === 429
              ? "Try again in 15 minutes."
              : signup
                ? "Check your details or try signing in."
                : "Check your email and password.",
          );
          return;
        }
        setUser(r.data);
        go("Account");
      } else {
        const r =
          mode === "Delete account"
            ? await api.POST("/api/account/delete", { body: { password } })
            : await api.POST("/api/auth/logout");
        if (!r.response.ok) {
          setError("Could not complete this request. Check your password.");
          return;
        }
        setUser(undefined);
        setResume("");
        history.replaceState(null, "", location.pathname);
        go("Sign in");
      }
    } catch {
      setError("Connection failed. Please retry.");
    } finally {
      setTask("");
    }
  }
  return (
    <main className="workspace entry">
      <Brand />
      <section className="panel">
        <p className="kicker">
          {signup
            ? "Keep your work"
            : mode === "Account"
              ? "Your workspace"
              : "Meritloom account"}
        </p>
        <h1>{signup ? "Create account" : mode}</h1>
        <form key={mode} onSubmit={submit}>
          <fieldset disabled={busy}>
            {mode === "Account" ? (
              <>
                <p>{user?.email}</p>
                {resume && (
                  <>
                    <p>
                      Your guest resume is ready to download in this session.
                    </p>
                    {["pdf", "docx"].map((k) => (
                      <a
                        className="action primary"
                        key={k}
                        download
                        href={
                          resume +
                          k +
                          "?version=" +
                          new URLSearchParams(location.hash.slice(1)).get(
                            "version",
                          )
                        }
                      >
                        <Download size={16} /> Download {k.toUpperCase()}
                      </a>
                    ))}
                  </>
                )}
                <Link href="/dashboard/chat/" className="action primary">
                  Open workspace
                </Link>
                <Link href="/import/" className="action">
                  Import a resume
                </Link>
                <Link href="/interview/" className="action">
                  Career interview
                </Link>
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
                {mode === "Delete account" ? (
                  <p>
                    This permanently deletes your account and saved information.
                    Enter your password to confirm.
                  </p>
                ) : (
                  <>
                    {signup ? (
                      <p>
                        Keep your guest work and download more resumes. Choose a
                        unique Meritloom password and save it safely. Email
                        resets are unavailable.
                      </p>
                    ) : (
                      <p>
                        {user?.guest
                          ? "Signing in opens your saved profile. Guest edits stay separate."
                          : "Access your saved resumes and career profile."}
                      </p>
                    )}
                    <label>
                      Email address
                      <input
                        name="email"
                        required
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                      />
                    </label>
                  </>
                )}
                <label htmlFor="secret">Password</label>
                <div className="secret">
                  <input
                    id="secret"
                    type={visible ? "text" : "password"}
                    value={password}
                    onChange={(e) => write(e.target.value)}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete={signup ? "new-password" : "current-password"}
                    aria-describedby={signup ? "rules" : undefined}
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => show(!visible)}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {signup && (
                  <div id="rules">
                    <div className="checks">
                      {rules.map(([label, rule]) => (
                        <span key={label} data-met={rule.test(password)}>
                          {rule.test(password) && <Check size={14} />}
                          {label}
                        </span>
                      ))}
                    </div>
                    {password && (
                      <div
                        className="strength"
                        data-rating={strength}
                        aria-live="polite"
                      >
                        <i />
                        {strength}
                      </div>
                    )}
                  </div>
                )}
                <button className="primary" disabled={signup && !valid}>
                  {mode}
                </button>
                {mode === "Sign in" ? (
                  <button type="button" onClick={() => go("Register")}>
                    Create account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => go(signup ? "Sign in" : "Account")}
                  >
                    {signup ? "Sign in" : "Back"}
                  </button>
                )}
              </>
            )}
          </fieldset>
        </form>
        <Feedback label={task} busy={busy} error={error} />
        {mode === "Sign in" && (
          <Link
            className="guestLink"
            href={user?.guest ? "/dashboard/chat/" : "/"}
          >
            Continue as guest →
          </Link>
        )}
      </section>
    </main>
  );
}
