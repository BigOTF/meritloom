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
  const picker = useRef<HTMLInputElement>(null);
  const [paste, mode] = useState(false);
  const [fileName, name] = useState("");
  const [drag, highlight] = useState(false);
  const [expanded, expand] = useState(false);

  const [stage, status] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [result, show] = useState<{
    profile: Profile | null;
    proposal: Content;
    replaced: number;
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
      const source = (await r.json()).text;
      setText(source);
      name(file.name);
      expand(false);
      await review(source, true);
    } catch {
      fail("Upload unavailable. Try pasting your text.");
    } finally {
      wait(false);
    }
  }
  async function review(source: string, connected = false) {
    if (!source.trim()) return;
    wait(true);
    status("Preparing your preview…");
    fail("");
    try {
      if (!connected) await ensureWorkspace();
      const [existing, parsed] = await Promise.all([
        api.GET("/api/profile"),
        api.POST("/api/extract", { body: { text: source, provider: null } }),
      ]);
      if (!existing.response.ok) {
        fail("Couldn’t open your workspace. Please retry.");
        return;
      }
      if (!parsed.data?.facts.length) {
        expand(true);
        fail(
          parsed.response.status === 422
            ? "Check the text for section headings such as Experience, Skills or Education, then retry."
            : "Couldn’t prepare your preview. Your text is still here.",
        );
        return;
      }
      const old = existing.data?.content;
      const kept = old?.facts.filter((f) => f.source !== "resume") ?? [];
      const facts = [...parsed.data.facts, ...kept];
      if (facts.length > 150) {
        fail(
          "This resume exceeds the limit of 150 entries. Shorten it and retry.",
        );
        return;
      }
      const contact = { ...parsed.data.contact };
      for (const key of [
        "name",
        "email",
        "phone",
        "location",
        "github",
        "linkedin",
        "website",
      ] as const) {
        const previous = old?.contact[key];
        if (!contact[key] && previous) contact[key] = previous;
      }
      show({
        profile: existing.data ?? null,
        proposal: { contact, facts },
        replaced: (old?.facts.length ?? 0) - kept.length,
      });
    } catch {
      fail("Connection interrupted. Please retry.");
    } finally {
      wait(false);
    }
  }
  if (result)
    return (
      <main className="wrap">
        <header className="intakeTop">
          <Brand />
          <Link
            href="/import/"
            onClick={(e) => {
              e.preventDefault();
              if (
                confirm("Discard unsaved changes and choose another resume?")
              ) {
                show(undefined);
                clear();
              }
            }}
          >
            Choose another file
          </Link>
        </header>
        <ProfileEditor
          initial={result.profile}
          proposal={result.proposal}
          imported={result.replaced}
        />
      </main>
    );
  const invalid = text.length > 32000;
  const clear = () => {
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
        <p>Preview your resume, then save it for future applications.</p>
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
                Import stays on Meritloom. No AI service receives your file.
              </p>
              <button
                disabled={invalid || !text.trim()}
                className="primary analyze"
                onClick={() => review(text)}
              >
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={18} />
                    {stage}
                  </>
                ) : (
                  <>
                    Preview resume
                    <ArrowRight size={17} />
                  </>
                )}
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
              Your file opens in a private preview. You decide when to save.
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
            router.push("/dashboard/edit/");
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
