"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import {
  ArrowUpRight,
  FileUp,
  MessagesSquare,
  X,
  ChevronDown,
  Check,
  ArrowRight,
} from "lucide-react";

export function Brand() {
  return (
    <Link className="brand" href="/">
      <svg
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        width="36"
        height="36"
        viewBox="0 0 36 36"
      >
        <rect width="36" height="36" rx="10" fill="#00634f" />
        <path
          d="M7 27V9l11 13L29 9v18"
          stroke="white"
          fill="none"
          strokeWidth="3.3"
          strokeLinejoin="round"
        />
        <path fill="#9af6c7" d="M13 8h10l-5 6z" />
      </svg>
      Meritloom
    </Link>
  );
}

export default function Landing() {
  const [choice, choose] = useState("");
  const [tailored, setTailored] = useState(true);
  const modal = useRef<HTMLDialogElement>(null);
  function start(label: string) {
    choose(label);
    modal.current?.showModal();
  }
  return (
    <MotionConfig reducedMotion="user">
      <main className="landing">
        <a href="#intro" className="skip">
          Skip to content
        </a>
        <header className="wrap bar">
          <Brand />
          <nav>
            <button
              className="howTrigger"
              aria-haspopup="dialog"
              onClick={() => start("How it works")}
            >
              How it works
            </button>
            <details
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector("summary")?.focus();
                }
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  e.currentTarget.open = false;
              }}
            >
              <summary>
                Explore <ChevronDown size={16} />
              </summary>
              <div className="menu">
                <a href="#example">Resume example</a>
                <a href="/dashboard/">Workspace</a>
              </div>
            </details>
          </nav>
          <Link className="action dark" href="/account/">
            Sign in <ArrowUpRight size={17} />
          </Link>
        </header>
        <section id="intro" className="wrap hero">
          <div>
            <p className="kicker">AI resume builder</p>
            <h1>
              Your experience,
              <br />
              <em>in the right words.</em>
            </h1>
            <p className="lead">
              Bring your resume and a job description. See what matches, refine
              each line and download a resume that sounds like you.
            </p>
            <div className="actions">
              <button
                className="primary"
                onClick={() => start("Upload a resume")}
              >
                <FileUp /> Upload a resume
              </button>
              <button onClick={() => start("Start from scratch")}>
                <MessagesSquare /> Start from scratch
              </button>
            </div>
            <p className="note">One free download · No account needed</p>
          </div>
          <div className="studio" id="example">
            <svg className="thread" viewBox="0 0 500 500" aria-hidden>
              {Array.from({ length: 16 }, (_, i) => (
                <path
                  key={i}
                  d={`M-60 ${210 + i * 9} C180 ${-150 + i * 11} 260 ${650 - i * 14} 570 ${230 + i * 9}`}
                  fill="none"
                  stroke="#749d8e"
                  strokeWidth="1"
                />
              ))}
            </svg>
            <article className="paper">
              <div className="resume-name">Ada Morgan</div>Product designer ·
              Lagos
              <h3>Experience</h3>
              <b>Product designer</b>
              <br />
              Studio North · 2022 – Present
              <motion.p
                key={String(tailored)}
                initial={{ y: 4 }}
                animate={{ y: 0 }}
                className="sample"
              >
                {tailored
                  ? "Redesigned onboarding for a mobile banking app using insights from customer interviews."
                  : "Worked on onboarding for a mobile banking app and interviewed customers."}
              </motion.p>
              <h3>Skills</h3>Interaction design · Prototyping · User research
            </article>
            <button
              className="change"
              aria-pressed={tailored}
              onClick={() => setTailored(!tailored)}
            >
              <Check size={17} />
              {tailored ? "Show original" : "Show tailored"}
              <ArrowRight size={16} />
            </button>
            <small>Illustrative resume</small>
          </div>
        </section>
        <footer className="wrap landingFoot">
          <span>Meritloom</span>
          <span>PDF & Word export</span>
          <span>Review every change</span>
        </footer>
        <dialog
          ref={modal}
          aria-labelledby="dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) modal.current?.close();
          }}
        >
          <div className="dialogBody">
            <button aria-label="Close" onClick={() => modal.current?.close()}>
              <X />
            </button>
            <p className="kicker">Meritloom guide</p>
            <h2 id="dialog-title">{choice}</h2>
            {choice === "How it works" ? (
              <>
                <ol className="guide">
                  {[
                    [
                      "Build your profile",
                      "Upload a PDF or Word resume, paste text or answer a few questions. Check your details before approving.",
                    ],
                    [
                      "Bring a job description",
                      "Paste the role you want. See where your skills match and what information might be missing.",
                    ],
                    [
                      "Review every change",
                      "Compare the original and tailored versions. Accept or edit each suggestion.",
                    ],
                    [
                      "Download your resume",
                      "Choose PDF or Word. Your first download is free as a guest. Sign in for more.",
                    ],
                  ].map(([title, detail], i) => (
                    <li key={title}>
                      <span>0{i + 1}</span>
                      <div>
                        <h3>{title}</h3>
                        <p>{detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <a className="action primary" href="/import/">
                  Upload a resume <ArrowRight size={18} />
                </a>
              </>
            ) : (
              <>
                <p>
                  {choice.startsWith("Upload")
                    ? "Choose PDF, DOCX or pasted text. You’ll be able to review extracted details before saving."
                    : choice.startsWith("Start")
                      ? "The guided interview asks about your experience one question at a time."
                      : "Create an account to save your career information and pick up where you left off. "}
                </p>
                <Link
                  className="action primary"
                  href={
                    choice.startsWith("Upload") ? "/import/" : "/interview/"
                  }
                >
                  {choice.startsWith("Upload")
                    ? "Continue as guest"
                    : "Continue to interview"}
                </Link>
                <div className="guestHint">
                  Guest sessions last 7 days. Sign up to keep your work.
                </div>
              </>
            )}
          </div>
        </dialog>
      </main>
    </MotionConfig>
  );
}
