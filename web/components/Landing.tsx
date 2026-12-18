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
        aria-hidden
        width="36"
        height="34"
        viewBox="0 0 36 34"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinejoin="round"
      >
        <path d="M2 31V4l16 20L34 4v27M9 31V15l9 12 9-12v16" />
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
      <main>
        <a href="#intro" className="skip">
          Skip to content
        </a>
        <header className="wrap bar">
          <Brand />
          <nav>
            <a href="#how">How it works</a>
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
                <a href="#profile">Career profile</a>
              </div>
            </details>
          </nav>
          <Link className="action dark" href="/account/">
            Get started <ArrowUpRight size={17} />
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
              Turn your career story into a resume for each role. Keep every
              claim grounded in work you’ve actually done.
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
            <p className="note">
              No resume yet? Start with a guided conversation.
            </p>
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
        <section id="how" className="wrap steps">
          <h2>How it works</h2>
          <div>
            {[
              [
                "Build your profile",
                "Save your experience once, then reuse it for future applications.",
              ],
              [
                "Bring a job description",
                "See which requirements match your skills and where details are missing.",
              ],
              [
                "Review every change",
                "Compare each suggestion with your original words before you decide.",
              ],
            ].map(([title, detail], i) => (
              <article key={title} id={i === 0 ? "profile" : undefined}>
                <span>0{i + 1}</span>
                <h3>{title}</h3>
                <p>{detail}</p>
              </article>
            ))}
          </div>
        </section>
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
            <h2 id="dialog-title">{choice}</h2>
            <p>
              {choice.startsWith("Upload")
                ? "Choose PDF, DOCX or pasted text. You’ll be able to review extracted details before saving."
                : choice.startsWith("Start")
                  ? "The guided interview is coming soon. It will ask about your experience one question at a time."
                  : "Create an account to save your career information and pick up where you left off. "}
            </p>
            <Link
              className="action primary"
              href={choice.startsWith("Upload") ? "/import/" : "/account/"}
            >
              {choice.startsWith("Upload")
                ? "Review a resume"
                : "Sign in to build a profile manually"}
            </Link>
          </div>
        </dialog>
      </main>
    </MotionConfig>
  );
}
