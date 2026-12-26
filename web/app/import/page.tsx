"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import ProfileEditor from "../../components/ProfileEditor";
import ResumeProgress from "../../components/ResumeProgress";
import {
  CloudUpload,
  ClipboardPaste,
  FileText,
  FileUp,
  ArrowRight,
  ShieldCheck,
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
const linkFields = {
  website: "Portfolio website",
  github: "GitHub profile",
  linkedin: "LinkedIn profile",
  url: "Project link",
};
const linkKeys = Object.keys(linkFields) as (keyof typeof linkFields)[];
const blankLinks = {
  website: "",
  github: "",
  linkedin: "",
  url: "",
  title: "",
  details: "",
};
export default function ImportPage() {
  const [links, setLinks] = useState(blankLinks);
  function validateLinks() {
    for (const key of linkKeys) {
      const value = links[key].trim();
      if (!value) continue;
      if (
        !/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s<>\\]*)?$/i.test(
          value,
        )
      )
        return (
          "Check the address for " +
          linkFields[key] +
          ". Use a public web address."
        );
      const host = value
        .replace(/^https?:\/\//i, "")
        .split(/[/?#]/)[0]
        .toLowerCase();
      if (
        (key === "github" || key === "linkedin") &&
        host !== key + ".com" &&
        !host.endsWith("." + key + ".com")
      )
        return "Use a " + key + ".com link for your " + linkFields[key] + ".";
    }
    if ((links.details.trim() || links.url.trim()) && !links.title.trim())
      return "Add a project name for your project link or notes.";
    return "";
  }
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
    const issue = validateLinks();
    if (issue) {
      fail(issue);
      return;
    }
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
    const issue = validateLinks();
    if (issue) {
      fail(issue);
      return;
    }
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
      if (links.title.trim())
        facts.push({
          id: crypto.randomUUID(),
          section: "project",
          organization: "",
          degree: "",
          stack: "",
          title: links.title.trim(),
          url: links.url.trim(),
          details: links.details.trim(),
          source: "manual",
        });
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
      for (const key of ["github", "linkedin", "website"] as const) {
        if (links[key].trim()) contact[key] = links[key].trim();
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
                setLinks(blankLinks);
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
          <details className="portfolioIntake">
            <summary>
              Add links or a project <small>Optional</small>
            </summary>
            <p>
              Fill in anything missing from your resume. These links take
              priority in your preview. We never open them.
            </p>
            {(["website", "github", "linkedin"] as const).map((key) => (
              <label key={key}>
                {linkFields[key]}
                <input
                  inputMode="url"
                  maxLength={500}
                  placeholder={
                    key === "website"
                      ? "yourname.dev"
                      : key +
                        ".com/" +
                        (key === "linkedin" ? "in/" : "") +
                        "yourname"
                  }
                  value={links[key]}
                  onChange={(e) => {
                    fail("");
                    setLinks({ ...links, [key]: e.target.value });
                  }}
                />
              </label>
            ))}
            <label>
              Project name
              <input
                maxLength={180}
                value={links.title}
                onChange={(e) => {
                  fail("");
                  setLinks({ ...links, title: e.target.value });
                }}
              />
            </label>
            <label>
              Project link
              <input
                inputMode="url"
                maxLength={500}
                value={links.url}
                onChange={(e) => {
                  fail("");
                  setLinks({ ...links, url: e.target.value });
                }}
              />
            </label>
            <label>
              Your contribution
              <textarea
                rows={3}
                maxLength={3000}
                placeholder="What did you build or improve?"
                value={links.details}
                onChange={(e) =>
                  setLinks({ ...links, details: e.target.value })
                }
              />
            </label>
          </details>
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
          {!busy && (paste || fileName) && (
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
                Preview resume
                <ArrowRight size={17} />
              </button>
            </>
          )}
          {busy && (
            <ResumeProgress
              label={stage}
              hint="You can check and edit the details before saving."
            />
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
