"use client";
import { useEffect, useRef, useState } from "react";
import { Feedback } from "./Feedback";
import ResumeProgress from "./ResumeProgress";
import Link from "next/link";
import { motion, MotionConfig } from "framer-motion";
import {
  Check,
  ChartNoAxesColumn,
  ChevronDown,
  MessageSquarePlus,
  ArrowUp,
  ArrowUpRight,
  Files,
  FileCheck2,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { Definition, EntryPicker } from "./GapHelp";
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
        <Feedback busy error="" label="Loading your applications…" />
      ) : list.length === 0 ? (
        <Link href="/dashboard/chat/">Tailor your first resume</Link>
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
  const [skipped, skip] = useState<string[]>([]);
  const draftSequence = useRef(0);
  const [drafting, setDrafting] = useState(false);
  const [suggestion, setSuggestion] = useState<S["Suggestion"]>();
  const [draftHint, hint] = useState("");

  const [answer, setAnswer] = useState("");
  const incomplete = answer.includes("[describe what you did and the result]");
  const [entry, select] = useState("");
  const [saving, setSaving] = useState(false);
  const [turns, record] = useState<{ term: string; reply: string }[]>([]);
  const latest = useRef<HTMLElement>(null);
  const [notice, setNotice] = useState("");
  const evidenceRetry = useRef<{ key: string; id: string } | null>(null);
  const entries =
    result?.body.content.facts.filter((f) =>
      ["employment", "project", "achievement"].includes(f.section),
    ) ?? [];
  const [topic, setTopic] = useState("");
  const pending =
    result?.alignment?.missing.filter((term) => !skipped.includes(term)) ?? [];
  const gap = pending.includes(topic) ? topic : pending[0];
  const excerpt = gap ? postingExcerpt(message, gap) : "";
  const [exampleMode, askExample] = useState(false);
  const skillGap = !!gap && !result?.alignment.groups.Domain?.includes(gap);
  const [addSummary, include] = useState(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!turns.length) return;
    latest.current?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [turns]);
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
          <Link href="/dashboard/resume/">Review saved draft</Link>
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
    const text = message.trim().replace(/\b(you)(will)\b/gi, "$1 $2");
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
      (
        role ||
        (first.length <= 90 && !/\byou will\b|[.!?…]$/i.test(first)
          ? first
          : "")
      )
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
  function cancelDraft() {
    draftSequence.current++;
    setDrafting(false);
    hint("");
  }
  async function requestDraft(id: string) {
    if (!result || !gap || saving) return;
    const sequence = ++draftSequence.current;
    setDrafting(true);
    hint("");
    fail("");
    try {
      const res = await api.POST("/api/documents/{doc}/draft", {
        params: { path: { doc: result.id } },
        body: {
          fact_id: id,
          term: gap,
          version: result.version,
          provider: ai ? "auto" : null,
        },
      });
      if (sequence !== draftSequence.current) return;
      if (!res.data) throw Error();
      setSuggestion(res.data);
      setAnswer(res.data.text);
    } catch {
      if (sequence === draftSequence.current)
        hint("Couldn’t draft a line. Try again or write your own.");
    } finally {
      if (sequence === draftSequence.current) setDrafting(false);
    }
  }
  function chooseEntry(id: string) {
    if (entry === id) return;
    const manual = answer && answer !== suggestion?.text;
    cancelDraft();
    select(id);
    setSuggestion(undefined);
    fail("");
    if (manual) {
      hint("Your edits were kept. Check that they fit this entry.");
      return;
    }
    setAnswer("");
    void requestDraft(id);
  }
  function resetAnswer() {
    askExample(false);
    cancelDraft();
    setSuggestion(undefined);
    setAnswer("");
    select("");
    fail("");
    evidenceRetry.current = null;
  }
  async function confirmSkill() {
    if (!gap || !result || saving) return;
    const key = JSON.stringify(["skill", result.id, result.version, gap]);
    if (evidenceRetry.current?.key !== key)
      evidenceRetry.current = { key, id: crypto.randomUUID() };
    setSaving(true);
    fail("");
    try {
      const res = await api.POST("/api/documents/{doc}/skills", {
        params: { path: { doc: result.id } },
        body: {
          version: result.version,
          request_id: evidenceRetry.current.id,
          term: gap,
        },
      });
      if (!res.data) {
        fail(
          res.response.status === 409
            ? "This draft changed. Open the latest version."
            : "Couldn’t save the skill. Please retry or skip it.",
        );
        return;
      }
      record((prev) => [
        ...prev,
        { term: gap, reply: "Yes, add it to Skills." },
      ]);
      show(res.data);
      setNotice(
        gap +
          " added to Skills · " +
          result.alignment.after +
          "% → " +
          res.data.alignment.after +
          "%",
      );
      resetAnswer();
    } catch {
      fail("Connection interrupted. Retry to save this skill.");
    } finally {
      setSaving(false);
    }
  }
  async function confirmEvidence() {
    if (
      !result ||
      !gap ||
      !entry ||
      !answer.trim() ||
      incomplete ||
      drafting ||
      saving
    )
      return;
    const key = JSON.stringify([
      result.id,
      result.version,
      entry,
      gap,
      answer,
      suggestion?.replace_index,
    ]);
    if (evidenceRetry.current?.key !== key)
      evidenceRetry.current = { key, id: crypto.randomUUID() };
    setSaving(true);
    fail("");
    try {
      const response = await api.POST("/api/documents/{doc}/evidence", {
        params: { path: { doc: result.id } },
        body: {
          request_id: evidenceRetry.current.id,
          version: result.version,
          fact_id: entry,
          answer: answer.trim(),
          replace_index: suggestion?.replace_index ?? null,
          term: gap,
        },
      });
      if (!response.data) {
        fail(
          response.response.status === 409
            ? "This copy changed. Open your saved application to review the latest version."
            : response.response.status === 422
              ? "Write a short, factual example including " +
                gap +
                " in one line. Choose another entry if this one is full."
              : "Couldn’t save this answer. Check your session and retry.",
        );
        return;
      }
      record((prev) => [...prev, { term: gap, reply: answer }]);
      show(response.data);
      setNotice(
        "Saved to this copy · " +
          result.alignment.after +
          "% → " +
          response.data.alignment.after +
          "%",
      );
      resetAnswer();
    } catch {
      fail("Connection interrupted. Try saving your answer again.");
    } finally {
      setSaving(false);
    }
  }
  function clear() {
    setTopic("");
    record([]);
    resetAnswer();
    skip([]);
    setNotice("");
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
      <section className="chatDesk conversation">
        <div className="chatHead">
          <span className="chatMark">
            <Sparkles size={21} />
          </span>
          <div>
            <strong>
              Meritloom <span>Career assistant</span>
            </strong>
            <Link href="/dashboard/resume/">
              <FileCheck2 size={14} />
              {profile.version === revision
                ? "Resume ready"
                : "Using approved version " + revision}
            </Link>
          </div>
          {(role || result) && (
            <button disabled={busy || saving} onClick={clear}>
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
              <div className="welcomeTurn">
                <span className="chatHello">Let’s tailor your resume</span>
                <h1>What role are you applying for?</h1>
                <p>
                  Tell me the role or paste the job description. I’ll use your
                  saved resume to prepare a separate copy.
                </p>
              </div>
              {role && (
                <>
                  <div className="userTurn">{role}</div>
                  <p className="assistantTurn">
                    Paste the job description below, including the requirements
                    and responsibilities.
                  </p>
                </>
              )}
            </>
          )}
          {(busy || result) && (
            <details className="userTurn">
              <summary>
                <FileCheck2 size={16} />
                Job description
              </summary>
              {message}
            </details>
          )}
          {busy && (
            <ResumeProgress
              label="Matching your experience to the posting…"
              hint="You’ll review the tailored copy and any gaps next."
            />
          )}
          {error && (
            <p role="alert">
              {error}{" "}
              {!result && message.trim() && !busy && (
                <button type="button" onClick={send}>
                  Retry with this posting
                </button>
              )}
            </p>
          )}
          {result ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="editor chatResult"
            >
              <h1>{result.name.replace(/\b(you)(will)\b/gi, "$1 $2")}</h1>
              {result.alignment && <Coverage report={result.alignment} />}
              {turns.length > 0 && (
                <div
                  className="turnHistory"
                  role="log"
                  aria-label="Conversation"
                >
                  {turns.map(({ term, reply }, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <div className="assistantTurn">
                        <Sparkles size={16} />{" "}
                        {result.alignment.groups.Domain?.includes(term)
                          ? "Where have you used"
                          : "Have you used"}{" "}
                        {term}?
                      </div>
                      <div className="userTurn">{reply}</div>
                    </motion.div>
                  ))}
                </div>
              )}
              {notice && (
                <p role="status" className="turnReceipt">
                  <Check size={15} />
                  {notice}
                </p>
              )}
              {pending.length > 1 && (
                <div
                  className="topicPicker"
                  role="group"
                  aria-label="Choose a question"
                >
                  <span>Start with a skill you know</span>
                  {pending.map((term) => (
                    <button
                      key={term}
                      type="button"
                      aria-pressed={gap === term}
                      disabled={saving || drafting || !!answer.trim()}
                      onClick={() => {
                        if (term === gap) return;
                        resetAnswer();
                        setTopic(term);
                        setNotice("");
                        fail("");
                      }}
                    >
                      {term}
                    </button>
                  ))}
                  {answer.trim() && (
                    <small>
                      Confirm, clear or skip your answer before switching.
                    </small>
                  )}
                </div>
              )}
              {gap && (skillGap || entries.length > 0) ? (
                <motion.section
                  key={gap}
                  ref={latest}
                  className="gapChat"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="gapPrompt" aria-live="polite">
                    <Sparkles size={20} />
                    <div>
                      <small>
                        Meritloom ·{" "}
                        {
                          result.alignment.missing.filter(
                            (t) => !skipped.includes(t),
                          ).length
                        }{" "}
                        left to review
                      </small>
                      <h2>
                        {skillGap
                          ? "Have you used " + gap + "?"
                          : "Where have you used " + gap + "?"}
                      </h2>
                      <p>
                        {skillGap
                          ? "If you’ve used it, add it directly to Skills on this copy. You can also include an example."
                          : "What did you do, and what changed as a result?"}
                      </p>
                      {excerpt && (
                        <blockquote className="postingQuote">
                          <strong>From the job posting</strong>
                          {excerpt}
                        </blockquote>
                      )}
                      <Definition term={gap} />
                    </div>
                  </div>
                  {skillGap && !exampleMode ? (
                    <motion.div
                      className="skillReplies"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void confirmSkill()}
                      >
                        <Check size={18} />
                        {saving ? "Adding…" : "Yes, add " + gap + " to Skills"}
                      </button>
                      {entries.length > 0 && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => askExample(true)}
                        >
                          <MessageSquarePlus size={17} />
                          Add with an example
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          record((prev) => [
                            ...prev,
                            { term: gap, reply: "Skip this one." },
                          ]);
                          skip([...skipped, gap]);
                          resetAnswer();
                          setNotice("");
                        }}
                      >
                        No, skip this skill
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          skip(result.alignment.missing);
                          resetAnswer();
                          setNotice("");
                        }}
                      >
                        Review draft now
                      </button>
                    </motion.div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void confirmEvidence();
                      }}
                    >
                      <fieldset disabled={saving}>
                        {skillGap && (
                          <div className="draftTools">
                            <span>
                              Confirming adds {gap} to Skills and saves your
                              example below.
                            </span>
                            <button type="button" onClick={() => resetAnswer()}>
                              Back to choices
                            </button>
                          </div>
                        )}
                        <EntryPicker
                          entries={entries}
                          value={entry}
                          select={chooseEntry}
                        />
                        {entry && (
                          <div className="draftTools">
                            <span role="status">
                              {drafting
                                ? "Preparing your draft…"
                                : draftHint ||
                                  (incomplete
                                    ? "Replace the bracketed text with a real example, or skip this question."
                                    : suggestion?.replace_index != null
                                      ? suggestion.assisted
                                        ? "AI selected this edit"
                                        : "Suggested edit from your resume"
                                      : "")}
                            </span>
                            {!drafting && !answer && (
                              <button
                                type="button"
                                onClick={() => void requestDraft(entry)}
                              >
                                <Sparkles size={15} /> Draft for me
                              </button>
                            )}
                          </div>
                        )}
                        {suggestion?.replace_index != null && (
                          <details className="originalLine">
                            <summary>Line this will replace</summary>
                            <p>
                              {
                                entries
                                  .find((f) => f.id === entry)
                                  ?.details.split(/\r?\n/)[
                                  suggestion.replace_index
                                ]
                              }
                            </p>
                          </details>
                        )}
                        <label>
                          Your resume line
                          <textarea
                            rows={3}
                            required
                            maxLength={450}
                            value={answer}
                            onChange={(e) => {
                              cancelDraft();
                              setAnswer(
                                e.target.value.replace(/[\r\n]+/g, " "),
                              );
                            }}
                            placeholder={
                              "Describe your work using " + gap + "…"
                            }
                          />
                        </label>
                        <p>
                          Confirm only what’s true. This line goes into your
                          tailored copy exactly as written. Your saved profile
                          stays unchanged.
                        </p>
                        <div className="gapActions">
                          <button
                            className="primary action"
                            type="submit"
                            disabled={
                              !entry || !answer.trim() || drafting || incomplete
                            }
                          >
                            {saving ? "Saving…" : "Confirm & rescore"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              record((prev) => [
                                ...prev,
                                { term: gap, reply: "Skip this one." },
                              ]);
                              skip([...skipped, gap]);
                              resetAnswer();
                              setNotice("");
                            }}
                          >
                            Skip this question
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              skip(result.alignment.missing);
                              resetAnswer();
                              setNotice("");
                            }}
                          >
                            Review draft now
                          </button>
                        </div>
                      </fieldset>
                    </form>
                  )}
                </motion.section>
              ) : (
                <>
                  {result.alignment && (
                    <p role="status">
                      {result.alignment.after === 100
                        ? "All counted terms are covered. Review the wording before downloading."
                        : gap
                          ? "Add a role, project, achievement or skill in your profile to provide more evidence."
                          : "Review your draft below. Any remaining gaps are shown above."}
                    </p>
                  )}
                  <ResumeEditor initial={result} compact />
                  {result.alignment && (
                    <div className="alignment">
                      <Rescore report={result.alignment} />
                    </div>
                  )}
                </>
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
                  rows={3}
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
                  <span className="sendHint">
                    Enter to send · Shift + Enter for a new line
                  </span>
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
                  ? "Matching and drafting share posting text and selected resume excerpts with Groq or Gemini. Remove private data first. Free services may use inputs for training."
                  : "Your posting is saved with your copy. Matching stays on Meritloom."}
              </small>
            </form>
          )}
        </motion.div>
      </section>
    </MotionConfig>
  );
}

function Coverage({ report: r }: { report: S["Alignment"] }) {
  const delta =
    r.after !== null && r.before !== null ? r.after - r.before : null;
  return (
    <section className="alignment coverageCard" aria-label="Keyword coverage">
      <div className="coverageTitle">
        <ChartNoAxesColumn size={19} aria-hidden />
        Keyword coverage
      </div>
      {r.total > 0 && r.after !== null ? (
        <>
          <div className="coverageNumbers">
            <strong>
              {r.after}
              <span>%</span>
            </strong>
            <div>
              <div className="coverageSegments" aria-hidden="true">
                {Array.from({ length: r.total }, (_, i) => (
                  <motion.i
                    key={i}
                    initial={false}
                    animate={{
                      backgroundColor: i < r.hits ? "#078267" : "#e8d9bd",
                    }}
                    transition={{ duration: 0.25 }}
                  />
                ))}
              </div>
              <div className="coverageStats">
                <span>{r.hits} matched</span>
                <span>{r.total - r.hits} missing</span>
              </div>
            </div>
          </div>
          <details>
            <summary>
              <span className="coverageChange">
                {delta === null
                  ? "Tailored copy"
                  : delta === 0
                    ? "Same as original"
                    : (delta > 0 ? "+" : "") +
                      delta +
                      " pts from " +
                      r.before +
                      "%"}
              </span>
              <span className="coverageLink">
                ATS alignment <ChevronDown size={16} aria-hidden />
              </span>
            </summary>
            {r.total > 0 && (
              <>
                <p>
                  {r.hits} of {r.total} distinct terms matched in the generated
                  copy. Each counts equally. We round the percentage and exclude
                  negated statements. This measures wording, not hiring odds.
                </p>
                <div className="termKey">
                  <span>Strong matches</span>
                  <span>Missing or weak</span>
                </div>
                {Object.entries(r.groups).map(
                  ([name, terms]) =>
                    terms.length > 0 && (
                      <div key={name}>
                        <h3>{name}</h3>
                        <div className="termRow">
                          {terms.map((term) => {
                            const hit = r.strong.includes(term);
                            return (
                              <span key={term} data-hit={hit}>
                                <span aria-hidden>{hit ? "✓" : "−"}</span>
                                <span className="sr-only">
                                  {hit ? "Matched" : "Missing"}
                                </span>{" "}
                                {term}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ),
                )}
                <h3>Priorities for review</h3>
                <ol>
                  {r.priorities.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ol>
              </>
            )}
          </details>
        </>
      ) : (
        <p>
          No recognizable job terms. Include the required skills in the posting
          to get a score.
        </p>
      )}
    </section>
  );
}

function Rescore({ report: r }: { report: S["Alignment"] }) {
  const delta = (r.after ?? 0) - (r.before ?? 0);
  return (
    <>
      <div className="scoreHeading">
        <h3>Rescore and changes</h3>
        <b>
          {!r.total
            ? "Unscored"
            : delta === 0
              ? "No change"
              : (delta > 0 ? "+" : "") + delta + " points"}
        </b>
      </div>
      {r.total > 0 && delta === 0 && (
        <p>
          Coverage stayed at {r.after}%. Reordering existing evidence alone
          can’t increase the number of matched terms.
        </p>
      )}
      <div className="attempts">
        {r.iterations.map((pass, i) => (
          <div key={pass.label}>
            <span>{i + 1}</span>
            <div>
              <strong>{pass.label}</strong>
              <small>{pass.kept ? "Kept" : "Previous version retained"}</small>
            </div>
            <b>{pass.score === null ? "—" : pass.score + "%"}</b>
          </div>
        ))}
      </div>
      {r.changes.length > 0 ? (
        <details>
          <summary>Review changes ({r.changes.length})</summary>
          <ul>
            {r.changes.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </details>
      ) : (
        <p>Your original content was retained.</p>
      )}
    </>
  );
}

function postingExcerpt(message: string, term: string) {
  const lower = message.toLowerCase();
  const needle = term.toLowerCase();
  if (!needle) return "";
  for (
    let i = lower.indexOf(needle);
    i >= 0;
    i = lower.indexOf(needle, i + 1)
  ) {
    const end = i + needle.length;
    if (/[\p{L}\p{N}+#]/u.test((lower[i - 1] ?? "") + (lower[end] ?? "")))
      continue;
    const from = Math.max(i - 90, message.lastIndexOf("\n", i) + 1);
    const lineEnd = message.indexOf("\n", end);
    const to = Math.min(end + 100, lineEnd < 0 ? message.length : lineEnd);
    return (
      (from === i - 90 ? "…" : "") +
      message.slice(from, to).trim() +
      (to === end + 100 ? "…" : "")
    );
  }
  return "";
}
