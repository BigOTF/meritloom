"use client";
import Link from "next/link";
import Image from "next/image";
import { useRef, useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import {
  ArrowUpRight,
  FileUp,
  MessagesSquare,
  X,
  Sparkles,
  ShieldCheck,
  ArrowLeftRight,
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

function Threads() {
  return (
    <svg
      className="loomThreads"
      viewBox="0 0 1440 820"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="weave" x1="0%" x2="100%" y1="0%" y2="50%">
          <stop stopColor="#006856" />
          <stop offset=".24" stopColor="#76cfad" />
          <stop offset=".54" stopColor="#cbebc6" />
          <stop offset=".76" stopColor="#4ab699" />
          <stop offset="1" stopColor="#005644" />
        </linearGradient>
        <linearGradient id="silk" x1="0%" x2="100%">
          <stop stopColor="#a6eabc" />
          <stop offset=".32" stopColor="#00836c" />
          <stop offset=".62" stopColor="#a8dfba" />
          <stop offset="1" stopColor="#ddfac5" />
        </linearGradient>
      </defs>
      <path
        d="M-20 470 C210 545 165 970 640 844 S1220 472 1460 620 L1460 860 H-20Z"
        fill="url(#weave)"
        opacity=".17"
      />
      {Array.from({ length: 92 }, (_, i) => {
        const t = i / 91;
        return (
          <path
            key={i}
            d={`M-10 ${285 + 540 * t} C ${280 + 110 * t} ${386 + 600 * t} ${82 + 340 * t} ${971 - 400 * t} 615 ${822 + 120 * t} S 1150 ${800 - 430 * t} 1460 ${342 + 490 * t}`}
            stroke="url(#weave)"
            fill="none"
            strokeWidth={0.65 + t * 0.8}
            opacity={0.25 + 0.65 * t}
          />
        );
      })}
      {Array.from({ length: 58 }, (_, i) => {
        const t = i / 57;
        return (
          <path
            key={i}
            d={`M-15 ${655 + 280 * t} C 292 ${340 + 386 * t} 485 ${1120 - 220 * t} 865 ${854 - 52 * t} S 1270 ${520 + 286 * t} 1455 ${600 - 215 * t}`}
            stroke="url(#silk)"
            fill="none"
            strokeWidth="1.1"
            opacity=".65"
          />
        );
      })}
    </svg>
  );
}

export default function Landing() {
  const [choice, choose] = useState("");
  const [tailored, setTailored] = useState(true);
  const [style, setStyle] = useState<"Classic" | "Modern">("Modern");
  const styles = (
    <div className="sampleStyles" role="group" aria-label="Sample layout">
      {(["Classic", "Modern"] as const).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={style === name}
          onClick={() => setStyle(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
  const sample = (
    <Image
      unoptimized
      src={"/sample-" + style.toLowerCase() + ".png"}
      width={595}
      height={842}
      alt={style + " resume sample with a fictional candidate"}
    />
  );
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
        <Threads />
        <header className="homeHeader">
          <Brand />
          <nav aria-label="Main navigation">
            <button
              className="howTrigger"
              aria-haspopup="dialog"
              onClick={() => start("How it works")}
            >
              How it works
            </button>
            <button
              className="howTrigger sampleLink"
              aria-haspopup="dialog"
              onClick={() => {
                setTailored(true);
                start("Resume example");
              }}
            >
              Resume example
            </button>
            <Link className="action dark" href="/account/">
              Sign in <ArrowUpRight size={16} />
            </Link>
          </nav>
        </header>
        <section id="intro" className="homeIntro">
          <motion.div
            initial={{ y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38 }}
          >
            <button
              className="heroEyebrow"
              onClick={() => start("Template preview")}
              aria-haspopup="dialog"
            >
              <Sparkles size={15} />
              Explore templates <ArrowUpRight size={14} />
            </button>
            <h1>
              Your resume,
              <br />
              <em>tailored to the job.</em>
            </h1>
            <p className="heroText">
              Bring your resume and a job posting. See which skills match,
              review suggested edits and download a PDF or Word file.
            </p>
            <div className="heroActions">
              <button
                className="primary"
                onClick={() => start("Upload a resume")}
              >
                <FileUp size={20} />
                Upload a resume
              </button>
              <button onClick={() => start("Start from scratch")}>
                <MessagesSquare size={20} />
                Start from scratch
              </button>
            </div>
            <p className="heroTrust">
              <ShieldCheck size={16} />
              One free download · No account needed
            </p>
          </motion.div>
          <aside className="heroGallery" aria-label="Resume templates">
            <button
              type="button"
              className="samplePaper"
              aria-haspopup="dialog"
              aria-label="Enlarge sample resume"
              onClick={() => start("Template preview")}
            >
              <motion.span
                key={style}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24 }}
              >
                {sample}
              </motion.span>
              <span className="enlarge">
                <ArrowUpRight size={19} />
              </span>
            </button>
            {styles}
          </aside>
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
            <p className="kicker">Meritloom guide</p>
            <h2 id="dialog-title">{choice}</h2>
            {choice === "Template preview" ? (
              <div className="fullSample">
                {styles}
                {sample}
                <Link className="action primary" href="/import/">
                  Import my resume <ArrowRight size={16} />
                </Link>
              </div>
            ) : choice === "Resume example" ? (
              <>
                <article className="examplePage">
                  <strong>Ada Morgan</strong>
                  <p>Product designer · Lagos</p>
                  <h3>Experience</h3>
                  <b>Studio North · 2022 – Present</b>
                  <motion.p
                    key={String(tailored)}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="exampleLine"
                    data-tailored={tailored}
                    aria-live="polite"
                  >
                    {tailored
                      ? "Used customer interviews to redesign onboarding for a mobile banking app."
                      : "Worked on onboarding for a mobile banking app and interviewed customers."}
                  </motion.p>
                  <h3>Skills</h3>Interaction design · Prototyping · User
                  research
                </article>
                <button
                  className="exampleSwap"
                  onClick={() => setTailored(!tailored)}
                >
                  <ArrowLeftRight size={16} />
                  {tailored ? "Show original" : "Show tailored"}
                </button>
              </>
            ) : choice === "How it works" ? (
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
