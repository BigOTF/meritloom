"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import ProfileEditor from "../../components/ProfileEditor";
import {
  CloudUpload,
  ClipboardPaste,
  FileText,
  FileUp,
  ArrowRight,
  ShieldCheck,
  LoaderCircle,
  X,
  ChevronDown,
  Check,
} from "lucide-react";
import Link from "next/link";
import "./import.css";
import { Brand } from "../../components/Landing";

async function ensureWorkspace() {
  const r = await api.POST("/api/auth/guest");
  if (!r.data) throw Error();
  return r.data.id;
}
type Content = components["schemas"]["Content"];
type Profile = components["schemas"]["Profile"];
export default function ImportPage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const checkpoint = useRef<{
    owner: string;
    text: string;
    local: boolean;
    pages: Content[];
    total: number;
  } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [paste, mode] = useState(false);
  const [fileName, name] = useState("");
  const [drag, highlight] = useState(false);
  const [expanded, expand] = useState(false);
  const [local, keepLocal] = useState(false);
  const [stage, status] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [result, show] = useState<{
    profile: Profile | null;
    proposal: Content;
    oldJobs: Set<string>;
  }>();
  async function upload(file: File) {
    wait(true);
    fail("");
    status("Reading your file…");
    try {
      const kind = file.name.split(".").pop()?.toLowerCase();
      if (!["pdf", "docx"].includes(kind ?? "") || file.size > 5242880) {
        fail("Use PDF or DOCX up to 5 MiB.");
        return;
      }
      await ensureWorkspace();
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
      checkpoint.current = null;
      setText((await r.json()).text);
      name(file.name);
      expand(false);
    } catch {
      fail("Upload unavailable. Try pasting your text.");
    } finally {
      wait(false);
    }
  }
  async function review() {
    if (!text.trim()) return;
    status("Organizing your experience…");
    wait(true);
    fail("");
    try {
      const owner = await ensureWorkspace();
      const existing = await api.GET("/api/profile");
      if (!existing.response.ok) {
        fail("Please refresh to reconnect.");
        return;
      }
      let progress = checkpoint.current;
      if (
        !progress ||
        progress.owner !== owner ||
        progress.text !== text ||
        progress.local !== local
      ) {
        progress = { owner, text, local, pages: [], total: 1 };
        checkpoint.current = progress;
      }
      while (progress.pages.length < progress.total) {
        const batch = progress.pages.length;
        status(
          batch === 0
            ? "Organizing your experience…"
            : "Analyzing part " + (batch + 1) + " of " + progress.total + "…",
        );
        const r = await api.POST("/api/extract", {
          body: { text, provider: local ? null : "auto", batch },
        });
        if (!r.data) {
          const code = r.response.status;
          if (code === 429)
            fail("Daily AI limit reached. You can still import without AI.");
          else if (code === 503)
            fail("Analysis is unavailable. Retry or import without AI.");
          else if (code === 422)
            fail(
              local
                ? "Add section headings like Skills or Education, or enter details manually."
                : "Check for readable career entries. For a very long resume, import one section at a time.",
            );
          else if (code === 401 || code === 403)
            fail(
              "Session interrupted. Allow cookies for this site and try again.",
            );
          else
            fail(
              "Analysis interrupted (HTTP " +
                code +
                "). Retry to continue from part " +
                (batch + 1) +
                ", or import without AI.",
            );
          return;
        }
        const total = "total_batches" in r.data ? r.data.total_batches : 1;
        if (
          !Number.isInteger(total) ||
          total < 1 ||
          total > 16 ||
          (batch > 0 && progress.total !== total)
        ) {
          checkpoint.current = null;
          fail("The analysis changed. Please retry.");
          return;
        }
        progress.total = total;
        progress.pages.push(r.data);
      }
      const old = existing.data?.content;
      const incoming = progress.pages.flatMap((page) => page.facts);
      const facts = incoming.filter(
        (fact) =>
          !old?.facts.some(
            (previous) =>
              previous.source === "resume" &&
              previous.section === fact.section &&
              previous.evidence &&
              previous.evidence === fact.evidence,
          ),
      );
      const contact = { ...progress.pages[0].contact };
      for (const k of ["name", "phone", "location", "email"] as const) {
        const v = old?.contact[k];
        if (v) contact[k] = v;
      }
      if ((old?.facts.length ?? 0) + facts.length > 150) {
        fail("This would exceed 150 profile entries. Import fewer sections.");
        return;
      }
      checkpoint.current = null;
      const oldJobs = new Set(
        old?.facts
          .filter(
            (f) =>
              f.section === "employment" &&
              f.source === "resume" &&
              !incoming.some(
                (next) =>
                  next.section === "employment" &&
                  next.evidence &&
                  next.evidence === f.evidence,
              ),
          )
          .map((f) => f.id),
      );
      show({
        oldJobs,
        profile: existing.data ?? null,
        proposal: { contact, facts: [...(old?.facts ?? []), ...facts] },
      });
    } catch {
      fail(
        "Connection interrupted. Retry to continue, or import without AI. Your text is still here.",
      );
    } finally {
      wait(false);
    }
  }

  if (result)
    return (
      <main className="wrap">
        <Brand />
        <ProfileEditor
          oldJobs={result.oldJobs}
          initial={result.profile}
          proposal={result.proposal}
        />
      </main>
    );
  const invalid = text.length > 32000;
  const clear = () => {
    checkpoint.current = null;
    name("");
    setText("");
    expand(false);
    fail("");
  };
  return (
    <main className="intake">
      <header className="intakeTop">
        <Brand />
        <Link href="/interview/">
          Start from scratch <ArrowRight size={16} />
        </Link>
      </header>
      <section className="intakeCard">
        <h1>Bring your resume</h1>
        <p>We’ll organize your experience into a profile you can review.</p>
        <fieldset disabled={busy}>
          <div className="inputMode">
            <button
              aria-pressed={!paste}
              onClick={() => {
                mode(false);
                fail("");
              }}
            >
              <FileUp size={17} />
              Upload file
            </button>
            <button
              aria-pressed={paste}
              onClick={() => {
                mode(true);
                fail("");
              }}
            >
              <ClipboardPaste size={17} />
              Paste text
            </button>
          </div>
          <input
            ref={picker}
            hidden
            type="file"
            aria-label="Choose resume file"
            accept=".pdf,.docx"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          {!paste &&
            (!fileName ? (
              <button
                type="button"
                className="dropResume"
                data-drag={drag}
                onClick={() => picker.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  highlight(true);
                }}
                onDragLeave={() => highlight(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  highlight(false);
                  if (busy) return;
                  const files = e.dataTransfer.files;
                  if (files.length !== 1) {
                    fail("Drop one PDF or Word file.");
                    return;
                  }
                  void upload(files[0]);
                }}
              >
                <span className="fileArt">
                  <FileText size={38} />
                  <CloudUpload size={28} />
                </span>
                <strong>
                  {drag ? "Release to upload" : "Drop your resume here"}
                </strong>
                <span>PDF or DOCX · Up to 5 MB</span>
                <span className="browse">
                  Browse files <ArrowRight size={16} />
                </span>
              </button>
            ) : (
              <div className="readyFile">
                <div>
                  <FileText />
                  <span>
                    <b>{fileName}</b>
                    <span>
                      <Check size={14} />
                      Ready to review
                    </span>
                  </span>
                  <button onClick={clear} aria-label="Remove file">
                    <X size={18} />
                  </button>
                </div>
                <button
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  {expanded ? "Hide text" : "Preview and edit text"}
                  <ChevronDown size={16} />
                </button>
              </div>
            ))}
          {(paste || expanded) && (
            <label className="pasteArea">
              Resume text
              <textarea
                value={text}
                rows={paste ? 7 : 4}
                onChange={(e) => {
                  checkpoint.current = null;
                  fail("");
                  setText(e.target.value);
                }}
                placeholder="Paste your resume here, including your experience, education and skills…"
              />
              <span>{text.length.toLocaleString()} / 32,000</span>
            </label>
          )}
          {invalid && (
            <p role="alert">Import up to 32,000 characters at a time.</p>
          )}
          {error && <p role="alert">{error}</p>}
          {(paste || fileName) && (
            <>
              <p className="privacy">
                <ShieldCheck size={17} />
                {local
                  ? "Only standard section headings are used. No text goes to an AI service."
                  : "Analyze and review sends resume text to Groq or Google Gemini. Remove private details first. These services may use inputs for training."}
              </p>
              <button
                disabled={invalid || !text.trim()}
                className="primary analyze"
                onClick={review}
              >
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={18} />
                    {stage}
                  </>
                ) : (
                  <>
                    {local ? "Import without AI" : "Analyze and review"}
                    <ArrowRight size={17} />
                  </>
                )}
              </button>
              <button
                className="quiet"
                onClick={() => {
                  checkpoint.current = null;
                  keepLocal(!local);
                  fail("");
                }}
              >
                {local
                  ? "Use AI analysis instead"
                  : "Prefer to import without AI?"}
              </button>
            </>
          )}
          {busy && !(paste || fileName) && (
            <div className="busyFile" role="status">
              <LoaderCircle className="spin" />
              {stage}
            </div>
          )}
          {!paste && !fileName && (
            <p className="privacy">
              <ShieldCheck size={17} />
              You can check the extracted text before analysis.
            </p>
          )}
        </fieldset>
      </section>
      <button
        className="quiet"
        disabled={busy}
        onClick={async () => {
          status("Opening workspace…");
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
        Enter manually instead <ArrowRight size={15} />
      </button>
    </main>
  );
}
