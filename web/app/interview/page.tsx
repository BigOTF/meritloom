"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { Brand } from "../../components/Landing";
import { Feedback } from "../../components/Feedback";
import ProfileEditor from "../../components/ProfileEditor";
import type { components } from "../../lib/schema";
type Progress = components["schemas"]["Progress"];
type Profile = components["schemas"]["Profile"];

export default function Interview() {
  const [state, set] = useState<Progress>();
  const [profile, review] = useState<Profile | null>();
  const [answer, write] = useState("");
  const [provider, choose] = useState<"groq" | "gemini">();
  const [busy, wait] = useState(true);
  const [error, fail] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api
      .POST("/api/auth/guest", { signal: controller.signal })
      .then((r) => {
        if (!r.response.ok) throw Error();
        return api.GET("/api/interview");
      })
      .then((r) => (r.data ? set(r.data) : fail("Sign in to resume.")))
      .catch(() => {
        if (!controller.signal.aborted) fail("Refresh to retry.");
      })
      .finally(() => {
        if (!controller.signal.aborted) wait(false);
      });
    return () => controller.abort();
  }, []);
  async function send(value: string | null) {
    if (!state) return;
    wait(true);
    fail("");
    try {
      const r = await api.POST("/api/interview", {
        body: { cursor: state.history.length, answer: value, provider },
      });
      if (!r.data) {
        fail("Could not save. Refresh to resume your latest question.");
        return;
      }
      set(r.data);
      write("");
    } catch {
      fail("Try again when connected.");
    } finally {
      wait(false);
    }
  }
  async function finish() {
    try {
      const r = await api.GET("/api/profile");
      if (!r.response.ok) {
        fail("Please sign in again.");
        return;
      }
      review(r.data ?? null);
    } catch {
      fail("Connection lost. Please retry.");
    }
  }
  if (profile !== undefined && state) {
    const old = profile?.content;
    return (
      <main className="wrap">
        <Brand />
        <ProfileEditor
          initial={profile}
          proposal={{
            contact: old?.contact ?? { name: "", phone: "", location: "" },
            facts: [
              ...(old?.facts ?? []),
              ...state.entries.filter(
                (f) => !old?.facts.some((o) => o.id === f.id),
              ),
            ],
          }}
        />
      </main>
    );
  }
  return (
    <main className="workspace">
      <Brand />
      <section className="panel">
        <p className="kicker">Career interview</p>
        <h1>Tell your story</h1>
        <p>Each submitted answer is saved. Return any time to continue.</p>
        {state && (
          <>
            <details>
              <summary>Previous answers ({state.history.length})</summary>
              {state.history.map((t) => (
                <article key={t.id}>
                  <b>{t.question}</b>
                  <p>{t.answer ?? "Skipped"}</p>
                </article>
              ))}
            </details>
            {state.question ? (
              <fieldset disabled={busy}>
                <label aria-live="polite">
                  {state.question.text}
                  <textarea
                    rows={5}
                    maxLength={1500}
                    value={answer}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                {state.question.topic === "transfer" && (
                  <label>
                    Optional AI follow-up. Send this answer only, without
                    personal details. Providers may use inputs for training.
                    <select
                      value={provider ?? ""}
                      onChange={(e) =>
                        choose((e.target.value as typeof provider) || undefined)
                      }
                    >
                      <option value="">Keep local questions</option>
                      <option value="groq">Groq</option>
                      <option value="gemini">Gemini</option>
                    </select>
                  </label>
                )}
                <button
                  disabled={!answer.trim()}
                  className="primary"
                  onClick={() => send(answer)}
                >
                  Save and continue
                </button>
                <button onClick={() => send(null)}>Skip question</button>
              </fieldset>
            ) : (
              <p>Ready for review. Edit your answers before approving.</p>
            )}
            {state.entries.length > 0 && (
              <button disabled={busy} onClick={finish}>
                Review answers
              </button>
            )}
          </>
        )}
        <Feedback busy={busy} error={error} />
        <Link href="/account/" className="action">
          {state ? "Pause and exit" : "Sign in"}
        </Link>
      </section>
    </main>
  );
}
