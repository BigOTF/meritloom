"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, MotionConfig } from "framer-motion";
import {
  ArrowUp,
  ArrowUpRight,
  Files,
  FileCheck2,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import ResumeEditor from "./ResumeEditor";
type S = components["schemas"];

function Applications() {
  const [list, setList] = useState<S["Summary"][]>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    api
      .GET("/api/documents")
      .then((r) => {
        if (live && r.data) setList(r.data);
        else if (live) fail(true);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className="chatDesk">
      <h1>Applications</h1>
      <p>Revisit the job matches behind your saved resumes.</p>
      {error ? (
        <p role="alert">Couldn’t load your applications. Refresh to retry.</p>
      ) : !list ? (
        <p role="status">Loading applications…</p>
      ) : list.length === 0 ? (
        <a href="#chat">Tailor your first resume</a>
      ) : (
        list.map((item) => (
          <div key={item.id} className="appRow">
            <Files size={18} />
            <strong>{item.name}</strong>
            <Link href={"/jobs/#" + item.job_id}>Job match</Link>
            <Link href={"/editor/#" + item.id}>
              Resume <ArrowUpRight size={15} />
            </Link>
          </div>
        ))
      )}
    </section>
  );
}

export default function CareerChat({
  profile,
  applications,
}: {
  profile: S["Profile"] | null;
  applications: boolean;
}) {
  const [message, write] = useState("");
  const [role, setRole] = useState("");
  const [ai, enable] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [result, show] = useState<S["Generated"]>();
  const [addSummary, include] = useState(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  if (applications) return <Applications />;
  if (!profile?.approved_version)
    return (
      <section className="chatDesk startChat">
        <span className="chatMark">
          <FileCheck2 />
        </span>
        <h1>
          {profile ? "Finish reviewing your resume" : "Start with your resume"}
        </h1>
        <p>
          Save your resume once, then paste a job description to get a tailored
          copy.
        </p>
        <Link href="/import/" className="primary action">
          <Upload size={18} />
          Upload resume
        </Link>
        {profile ? (
          <a href="#resume">Review saved draft</a>
        ) : (
          <Link href="/interview/">Start with a career interview</Link>
        )}
      </section>
    );
  const { id, approved_version: revision } = profile;
  const canAdd =
    profile.version === revision &&
    profile.content.facts.some(
      (f) => f.section === "employment" && f.details,
    ) &&
    !profile.content.facts.some(
      (f) =>
        f.section === "goal" &&
        /^(professional )?summary$/i.test(f.title) &&
        f.details,
    );
  async function send() {
    const text = message.trim();
    if (!text || busy || !revision) return;
    fail("");
    if (
      !role &&
      text.length <= 100 &&
      !/[\n:]/.test(text) &&
      !/(required|responsibilities|must have|experience with|skills|preferred)/i.test(
        text,
      )
    ) {
      setRole(text);
      write("");
      box.current?.focus();
      return;
    }
    const first = text.split("\n")[0];
    const title =
      (role || (first.length <= 90 ? first : ""))
        .replace(
          /^(?:i (?:want|need)(?: to apply for)?|tailor (?:my )?resume for)\s+(?:an?\s+)?/i,
          "",
        )
        .trim() || "Tailored resume";
    const key = JSON.stringify([id, revision, title, text, ai, addSummary]);
    if (retry.current?.key !== key)
      retry.current = { key, id: crypto.randomUUID() };
    wait(true);
    try {
      const response = await api.POST("/api/documents/generate", {
        body: {
          title,
          description: text,
          company: "",
          profile_id: id,
          include_summary: canAdd && addSummary,
          revision,
          request_id: retry.current.id,
          provider: ai ? "auto" : null,
        },
      });
      if (!response.data) {
        fail(
          response.response.status === 409
            ? "Your saved resume changed. Refresh to load it."
            : response.response.status === 401
              ? "Your session expired. Sign in again."
              : ai
                ? "Couldn’t complete AI matching. Turn it off to retry locally."
                : "Couldn’t prepare the resume. Check the posting and retry.",
        );
        return;
      }
      show(response.data);
    } catch {
      fail("Connection interrupted. Send again to retry.");
    } finally {
      wait(false);
    }
  }
  function clear() {
    show(undefined);
    include(false);
    write("");
    setRole("");
    fail("");
    retry.current = null;
    box.current?.focus();
  }
  return (
    <MotionConfig reducedMotion="user">
      <section className="chatDesk">
        <div className="chatHead">
          <span className="chatMark">
            <Sparkles size={21} />
          </span>
          <div>
            <strong>Meritloom</strong>
            <a href="#resume">
              <FileCheck2 size={14} />
              {profile.version === revision
                ? "Resume ready"
                : "Using approved version " + revision}
            </a>
          </div>
          {(role || result) && (
            <button disabled={busy} onClick={clear}>
              <RotateCcw size={16} /> Start over
            </button>
          )}
        </div>
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="chatBody"
        >
          {!result && (
            <>
              <h1>What role are you applying for?</h1>
              <p>
                Tell me the role or paste the job description. I’ll use your
                saved resume to prepare a separate copy.
              </p>
              {role && (
                <>
                  <div className="userTurn">{role}</div>
                  <p>
                    Paste the job description below, including the requirements
                    and responsibilities.
                  </p>
                </>
              )}
            </>
          )}
          {(busy || result) && (
            <details className="userTurn">
              <summary>Job description</summary>
              {message}
            </details>
          )}
          {busy && (
            <p role="status">
              <LoaderCircle size={18} className="motion-safe:animate-spin" />{" "}
              Matching your experience and preparing your resume…
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {result ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="editor chatResult"
            >
              <h1>{result.name}</h1>
              <p role="status">
                {JSON.stringify(result.body.content.facts) ===
                JSON.stringify(result.baseline.facts)
                  ? "I found no supported changes for this posting. Your original wording is intact."
                  : "Your tailored copy is ready. Review the changes or download it below."}
              </p>
              {result.alignment && (
                <details className="alignment">
                  <summary>
                    ATS alignment{" "}
                    <b>
                      {result.alignment.before ?? "—"} →{" "}
                      {result.alignment.after === null
                        ? "Unscored"
                        : result.alignment.after + "/100"}
                    </b>
                  </summary>
                  <p>
                    {result.alignment.hits} of {result.alignment.total} distinct
                    job terms appear in the tailored resume. The score is the
                    percentage with literal evidence, rounded to a whole number.
                    It estimates keyword coverage, not hiring odds.
                  </p>
                  <h3>Job keywords</h3>
                  {Object.entries(result.alignment.groups).map(
                    ([name, terms]) =>
                      terms.length > 0 && (
                        <p key={name}>
                          <strong>{name}</strong> · {terms.join(", ")}
                        </p>
                      ),
                  )}
                  <h3>Strong matches</h3>
                  <p>
                    {result.alignment.strong.join(", ") || "No confirmed terms"}
                  </p>
                  <h3>Missing or weak</h3>
                  <p>
                    {result.alignment.missing.join(", ") ||
                      "No additional terms identified"}
                  </p>
                  <h3>Priorities for review</h3>
                  <ol>
                    {result.alignment.priorities.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </details>
              )}
              <ResumeEditor initial={result} compact />
              {result.alignment && (
                <div className="alignment">
                  <h3>Rescore and changes</h3>
                  {result.alignment.iterations.map((step) => (
                    <p key={step}>{step}</p>
                  ))}
                  <ul>
                    {result.alignment.changes.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                  {result.alignment.questions.length > 0 && (
                    <>
                      <h3>Can you fill these gaps?</h3>
                      <ol>
                        {result.alignment.questions.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ol>
                      <a href="#resume">Review my resume and add evidence</a>
                    </>
                  )}
                </div>
              )}
            </motion.div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              {canAdd && (
                <label className="summaryChoice">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={addSummary}
                    onChange={(e) => include(e.target.checked)}
                  />{" "}
                  Should I add a 2–3 line summary?
                </label>
              )}
              <div className="chatInput">
                <textarea
                  ref={box}
                  disabled={busy}
                  aria-label="Message Meritloom"
                  maxLength={16000}
                  rows={5}
                  placeholder={
                    role
                      ? "Paste the job description…"
                      : "I’m applying for a frontend engineer role…"
                  }
                  value={message}
                  onChange={(e) => {
                    write(e.target.value);
                    fail("");
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                />
                <div>
                  <label>
                    <input
                      type="checkbox"
                      checked={ai}
                      disabled={busy}
                      onChange={(e) => enable(e.target.checked)}
                    />{" "}
                    AI matching
                  </label>
                  <button
                    aria-label="Send message"
                    className="primary"
                    disabled={busy || !message.trim()}
                  >
                    <ArrowUp size={21} />
                  </button>
                </div>
              </div>
              <small>
                {ai
                  ? "Sending shares posting text and selected resume excerpts with Groq or Gemini. Remove private data first. Free services may use inputs for training."
                  : "Your posting is saved with your copy. Matching stays on Meritloom."}
              </small>
            </form>
          )}
        </motion.div>
      </section>
    </MotionConfig>
  );
}
