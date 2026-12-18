"use client";
import { useState, useEffect, useRef, Fragment } from "react";
import Link from "next/link";
import {
  ArrowUp,
  Check,
  ChevronRight,
  CloudCheck,
  Pause,
  RefreshCw,
  Sparkles,
  CornerDownLeft,
  LoaderCircle,
} from "lucide-react";
import { motion, MotionConfig } from "framer-motion";
import { api } from "../../lib/api";
import { Brand } from "../../components/Landing";
import ProfileEditor from "../../components/ProfileEditor";
import type { components } from "../../lib/schema";
import "./chat.css";

type Progress = components["schemas"]["Progress"];
type Profile = components["schemas"]["Profile"];
const topics = [
  ["goal", "Career goals"],
  ["education", "Education"],
  ["employment", "Work experience"],
  ["project", "Projects"],
  ["skill", "Technical skills"],
  ["transfer", "Transferable skills"],
  ["achievement", "Achievements"],
  ["certification", "Certifications"],
];
const offline =
  "I couldn’t reach the interview service. Check your connection and try again.";
function message(status: number) {
  if (status === 429)
    return "Too many attempts. Please wait 15 minutes before trying again.";
  if (status === 403)
    return "This address couldn’t connect securely. Open Meritloom on localhost in development.";
  if (status === 401)
    return "Your session is unavailable. Allow cookies for this site and reconnect.";
  return offline;
}
function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="fromGuide">
      <span className="guideMark">
        <Sparkles size={17} />
      </span>
      <div className="bubble">{children}</div>
    </div>
  );
}
export default function Interview() {
  const [state, set] = useState<Progress>();
  const [profile, review] = useState<Profile | null>();
  const [answer, write] = useState("");
  const [provider, choose] = useState<"groq" | "gemini">();
  const [busy, wait] = useState(true);
  const [error, fail] = useState("");
  const [retry, connect] = useState(0);
  const [pending, queue] = useState<string | null | undefined>();
  const [guest, isGuest] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const question = state?.question;
  const count = state?.history.length ?? 0;
  const current = topics.find((t) => t[0] === question?.topic);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      try {
        const session = await api.POST("/api/auth/guest", { signal });
        if (!session.data) {
          fail(message(session.response.status));
          return;
        }
        isGuest(session.data.guest);
        const r = await api.GET("/api/interview", { signal });
        if (!r.data) {
          fail(message(r.response.status));
          return;
        }
        set(r.data);
      } catch {
        if (!signal.aborted) fail(offline);
      } finally {
        if (!signal.aborted) wait(false);
      }
    }
    queueMicrotask(() => {
      if (!signal.aborted) void load();
    });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    const area = log.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [state, pending, error, busy]);
  useEffect(() => {
    if (
      !busy &&
      state &&
      question &&
      document.activeElement === document.body &&
      window.matchMedia("(pointer:fine)").matches
    )
      input.current?.focus({ preventScroll: true });
  }, [busy, state, question]);
  async function send(value: string | null) {
    if (!state || busy || !question) return;
    fail("");
    wait(true);
    queue(value);
    try {
      const r = await api.POST("/api/interview", {
        body: {
          cursor: count,
          answer: value,
          provider: question.topic === "transfer" ? provider : undefined,
        },
      });
      if (!r.data) {
        if (r.response.status === 409) {
          const latest = await api.GET("/api/interview");
          if (latest.data) {
            set(latest.data);
            if (latest.data.history[count]?.answer === value) write("");
            else
              fail(
                "The interview changed in another tab. Check the new question before sending.",
              );
            return;
          }
        }
        fail(
          r.response.status === 401
            ? message(401)
            : "Couldn’t save this reply. Your draft is still here. Try sending again.",
        );
        return;
      }
      set(r.data);
      write("");
      choose(undefined);
    } catch {
      fail("Connection lost. Your draft is still here. Try sending again.");
    } finally {
      queue(undefined);
      wait(false);
    }
  }
  async function finish() {
    wait(true);
    fail("");
    try {
      const r = await api.GET("/api/profile");
      if (!r.response.ok) {
        fail(message(r.response.status));
        return;
      }
      review(r.data ?? null);
    } catch {
      fail(offline);
    } finally {
      wait(false);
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
    <MotionConfig reducedMotion="user">
      <main className="interview">
        <header className="interviewTop">
          <Brand />
          <Link href="/" className="leave">
            <Pause size={15} />
            Pause and exit
          </Link>
        </header>
        <div className="conversation">
          <aside className="roadmap">
            <p className="chapter">Career interview</p>
            <h1>
              Tell your <em>story.</em>
            </h1>
            <div className="stepMeter">
              <span>
                {count} of {topics.length} topics
              </span>
              <span>{current?.[1]}</span>
            </div>
            <progress
              aria-label="Interview progress"
              max={topics.length}
              value={count}
            />
            <ol>
              {topics.map(([key, label], i) => (
                <li
                  key={key}
                  aria-current={key === question?.topic ? "step" : undefined}
                >
                  <span>
                    {i < count ? (
                      state?.history[i].answer ? (
                        <Check size={15} />
                      ) : (
                        "–"
                      )
                    ) : (
                      i + 1
                    )}
                  </span>
                  {label}
                </li>
              ))}
            </ol>
            <p className="savedNote">
              <CloudCheck size={19} />
              {guest ? "Guest session · 7 days" : "Replies save as you go"}
            </p>
          </aside>
          <section className="chatPane" aria-label="Career interview chat">
            <header className="chatHead">
              <span className="guideMark">
                <Sparkles size={21} />
              </span>
              <div>
                <h2>Meritloom guide</h2>
                <p>
                  {busy
                    ? state
                      ? "Saving…"
                      : "Connecting…"
                    : state
                      ? "Career interview"
                      : "Connection paused"}
                </p>
              </div>
              {!!state?.entries.length && (
                <button onClick={finish} disabled={busy}>
                  Review answers <ChevronRight size={16} />
                </button>
              )}
            </header>
            <div
              ref={log}
              className="messages"
              role="log"
              aria-label="Interview messages"
              aria-live="polite"
            >
              <Bubble>
                Hi! I’ll help you build your resume, one question at a time. You
                can skip anything that doesn’t apply.
              </Bubble>
              {state?.history.map((t) => (
                <Fragment key={t.id}>
                  <Bubble>{t.question}</Bubble>
                  <div className="reply">{t.answer ?? "Skipped"}</div>
                </Fragment>
              ))}
              {question && (
                <motion.div
                  key={question.topic}
                  initial={{ y: 5 }}
                  animate={{ y: 0 }}
                >
                  <Bubble>{question.text}</Bubble>
                </motion.div>
              )}
              {pending !== undefined && (
                <div className="reply sending">{pending ?? "Skipped"}</div>
              )}
              {busy && (
                <Bubble>
                  <span className="dots" aria-label="Connecting">
                    <i />
                    <i />
                    <i />
                  </span>
                </Bubble>
              )}
              {state && !question && (
                <Bubble>
                  {state.entries.length
                    ? "That’s the last question. Review your answers to edit and approve your profile."
                    : "You skipped every question. You can still enter your details manually."}
                </Bubble>
              )}
            </div>
            {error && (
              <div className="chatAlert" role="alert">
                {error}
                {!busy && !state && (
                  <button
                    onClick={() => {
                      fail("");
                      wait(true);
                      connect((n) => n + 1);
                    }}
                  >
                    <RefreshCw size={15} />
                    Retry
                  </button>
                )}
              </div>
            )}
            {question ? (
              <form
                className="composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (answer.trim()) void send(answer.trim());
                }}
              >
                {question.topic === "transfer" && (
                  <label className="follow">
                    Optional AI follow-up. Providers may use this answer for
                    training. Leave out private details.
                    <select
                      disabled={busy}
                      value={provider ?? ""}
                      onChange={(e) =>
                        choose((e.target.value || undefined) as typeof provider)
                      }
                    >
                      <option value="">Keep questions local</option>
                      <option value="groq">Groq</option>
                      <option value="gemini">Gemini</option>
                    </select>
                  </label>
                )}
                <div className="messageBox">
                  <textarea
                    aria-label="Your answer"
                    ref={input}
                    rows={2}
                    placeholder="Type your answer…"
                    readOnly={busy}
                    maxLength={1500}
                    value={answer}
                    onChange={(e) => write(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                  <button
                    className="sendReply"
                    aria-label="Send answer"
                    disabled={busy || !answer.trim()}
                  >
                    {busy ? <LoaderCircle size={20} /> : <ArrowUp size={22} />}
                  </button>
                </div>
                <div className="chatTools">
                  <span>
                    {answer.length > 1300 ? (
                      answer.length + " / 1500"
                    ) : (
                      <>
                        <CornerDownLeft size={13} /> Enter to send · Shift +
                        Enter for a new line
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => send(null)}
                  >
                    Skip question <ChevronRight size={15} />
                  </button>
                </div>
              </form>
            ) : (
              state && (
                <div className="chatEnd">
                  {state.entries.length ? (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={finish}
                    >
                      Review my profile <ChevronRight size={16} />
                    </button>
                  ) : (
                    <Link className="action primary" href="/dashboard/">
                      Enter details manually
                    </Link>
                  )}
                </div>
              )
            )}
          </section>
        </div>
      </main>
    </MotionConfig>
  );
}
