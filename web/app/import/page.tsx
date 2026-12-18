"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import ProfileEditor from "../../components/ProfileEditor";
import { Feedback } from "../../components/Feedback";
import { Brand } from "../../components/Landing";

async function ensureWorkspace() {
  const r = await api.POST("/api/auth/guest");
  if (!r.response.ok) throw Error();
}
type Content = components["schemas"]["Content"];
type Profile = components["schemas"]["Profile"];
export default function ImportPage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [provider, setProvider] = useState<"groq" | "gemini">();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [result, show] = useState<{
    profile: Profile | null;
    proposal: Content;
  }>();
  async function upload(file: File) {
    wait(true);
    fail("");
    setText("");
    try {
      await ensureWorkspace();
      const kind = file.name.split(".").pop()?.toLowerCase();
      if (!["pdf", "docx"].includes(kind ?? "") || file.size > 5242880) {
        fail("Use PDF or DOCX up to 5 MiB.");
        return;
      }
      const r = await fetch("/api/ingest/" + kind, {
        method: "POST",
        body: file,
        headers: {
          "X-Meritloom": "1",
          "Content-Type":
            kind === "pdf"
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
      });
      if (!r.ok) {
        fail(
          r.status === 401
            ? "Refresh to reconnect."
            : "Unable to read file. Paste the text instead.",
        );
        return;
      }
      setText((await r.json()).text);
    } catch {
      fail("Upload unavailable. Try pasting your text.");
    } finally {
      wait(false);
    }
  }
  async function review() {
    if (!provider) return;
    wait(true);
    fail("");
    try {
      await ensureWorkspace();
      const existing = await api.GET("/api/profile");
      if (!existing.response.ok) {
        fail("Please refresh to reconnect.");
        return;
      }
      const r = await api.POST("/api/extract", { body: { text, provider } });
      if (!r.data) {
        fail(
          r.response.status === 429
            ? "Daily limit reached."
            : "Try a shorter excerpt or enter your details manually.",
        );
        return;
      }
      const old = existing.data?.content;
      const contact = { ...r.data.contact };
      for (const k of ["name", "phone", "location", "email"] as const) {
        const v = old?.contact[k];
        if (v) contact[k] = v;
      }
      show({
        profile: existing.data ?? null,
        proposal: { contact, facts: [...(old?.facts ?? []), ...r.data.facts] },
      });
    } catch {
      fail("Import unavailable. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <main className={result ? "wrap" : "workspace"}>
      <Brand />
      {result ? (
        <ProfileEditor initial={result.profile} proposal={result.proposal} />
      ) : (
        <section className="panel">
          <h1>Import a resume</h1>
          <fieldset disabled={busy}>
            <p>
              Your first download is free. Remove private information before
              analysis.
            </p>
            <label>
              PDF or DOCX
              <input
                type="file"
                accept=".pdf,.docx"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) upload(file);
                }}
              />
            </label>
            <label>
              Resume text
              <textarea
                rows={10}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <p>
              Send this excerpt to your chosen AI service for classification.
              Personal details may remain. Free services may use inputs to
              improve models.
            </p>
            <select
              aria-label="AI provider"
              value={provider ?? ""}
              onChange={(e) => setProvider(e.target.value as typeof provider)}
            >
              <option value="">Select a provider</option>
              <option value="groq">Groq</option>
              <option value="gemini">Gemini</option>
            </select>
            <button
              className="primary"
              disabled={!provider || !text.trim()}
              onClick={review}
            >
              Analyze and review
            </button>
            <button
              type="button"
              onClick={async () => {
                wait(true);
                try {
                  await ensureWorkspace();
                  router.push("/dashboard/");
                } catch {
                  fail("Unable to start a workspace. Please retry.");
                  wait(false);
                }
              }}
            >
              Enter manually instead
            </button>
          </fieldset>
          <Feedback busy={busy} error={error} />
        </section>
      )}
    </main>
  );
}
