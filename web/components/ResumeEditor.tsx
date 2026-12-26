import MotionChoice from "./MotionChoice";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ChevronRight, Save, CheckCircle2 } from "lucide-react";
import { useState, useRef } from "react";
import {
  ArrowUp,
  ArrowDown,
  Undo2,
  Redo2,
  Minus,
  Plus,
  Pencil,
  Eye,
  Scan,
} from "lucide-react";
import type { components } from "../lib/schema";
import SummaryStudio from "./SummaryStudio";
import { useDraft } from "../hooks/useDraft";
type S = components["schemas"];
type Section = S["Fact"]["section"];
const names = {
  employment: "Experience",
  project: "Projects",
  education: "Education",
  skill: "Skills",
  certification: "Certifications",
  achievement: "Achievements",
  goal: "Summary & goals",
  contact: "Contact & links",
};
function skillFields(f: S["Fact"]) {
  const split = f.title.indexOf(":");
  if (
    f.section === "skill" &&
    split > 0 &&
    !f.details &&
    f.title.slice(split + 1).trim()
  )
    return {
      title: f.title.slice(0, split).trim(),
      details: f.title.slice(split + 1).trim(),
    };
  return { title: f.title, details: f.details };
}
export default function ResumeEditor({
  initial,
  compact = false,
}: {
  initial: S["Document"];
  compact?: boolean;
}) {
  const d = useDraft(initial);
  const [active, select] = useState<Section | "contact" | null>(null);
  const panel = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(100);
  const reduced = useReducedMotion();
  function reveal(key: typeof active) {
    const pane = canvas.current;
    if (!pane || !key) return;
    const target = pane.querySelector<HTMLElement>(`[data-part="${key}"]`);
    if (!target) return;
    pane.scrollTo({
      top:
        pane.scrollTop +
        target.getBoundingClientRect().top -
        pane.getBoundingClientRect().top -
        24,
      left: 0,
      behavior: reduced ? "instant" : "smooth",
    });
  }
  function choose(key: typeof active) {
    select(key);
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
      reveal(key);
    });
  }
  function shortcut(key: NonNullable<typeof active>) {
    if (compact || original) return null;
    return (
      <button
        type="button"
        className="paperEdit"
        aria-label={"Edit " + names[key] + " from preview"}
        onClick={() => {
          view(false);
          choose(key);
        }}
      >
        <Pencil size={14} />
      </button>
    );
  }
  const { doc, body, edit } = d;
  const [original, show] = useState(false);
  const [preview, view] = useState(compact);
  const { facts, contact } = body.content;
  const sections = Array.from(new Set(facts.map((f) => f.section)));
  const displayed = original ? doc.baseline : body.content;
  const summaries = displayed.facts.filter(
    (f) =>
      f.section === "goal" &&
      /^(professional )?summary$/i.test(f.title) &&
      f.details,
  );
  const remaining = displayed.facts.filter((f) => !summaries.includes(f));
  const locked = d.busy || d.dirty || !!d.issue;
  const [exportError, setExportError] = useState("");
  const [gate, setGate] = useState(false);
  const [downloading, setDownloading] = useState(false);
  async function download(kind: "pdf" | "docx") {
    setDownloading(true);
    setExportError("");
    try {
      const r = await fetch(
        "/api/documents/" +
          doc.id +
          "/export/" +
          kind +
          "?version=" +
          doc.version,
        { headers: { "X-Meritloom": "1" } },
      );
      if (r.status === 402) {
        setGate(true);
        return;
      }
      if (!r.ok) {
        setExportError(
          r.status === 422
            ? "Check the document length or try the other format."
            : "Refresh the saved version and retry.",
        );
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = "resume-v" + doc.version + "." + kind;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      setExportError("Connection lost. Please retry.");
    } finally {
      setDownloading(false);
    }
  }
  function patch(id: string, fields: Partial<S["Fact"]>, reject = false) {
    edit({
      ...body,
      rejected: [
        ...body.rejected.filter((x) => x !== id),
        ...(reject ? [id] : []),
      ],
      content: {
        ...body.content,
        facts: facts.map((f) => (f.id === id ? { ...f, ...fields } : f)),
      },
    });
  }
  function move(key: Section, to: number) {
    if (to < 0 || to >= sections.length) return;
    const order = sections.filter((x) => x !== key);
    order.splice(to, 0, key);
    edit({
      ...body,
      content: {
        ...body.content,
        facts: order.flatMap((k) => facts.filter((f) => f.section === k)),
      },
    });
  }
  return (
    <>
      {!original && summaries[0] && (
        <SummaryStudio
          doc={doc}
          locked={locked}
          original={summaries[0].details}
          apply={(details) => patch(summaries[0].id, { details })}
        />
      )}
      {compact && (d.dirty || d.busy || d.issue || d.canUndo || d.canRedo) && (
        <div className="rowTools">
          <span role="status">
            {d.issue
              ? "Couldn’t save. Your changes are still here."
              : locked
                ? "Saving changes…"
                : "Changes saved"}
          </span>
          {d.issue && (
            <button
              onClick={() =>
                d.issue === "conflict" ? void d.reload(false) : d.retry()
              }
            >
              {d.issue === "conflict" ? "Load latest" : "Retry"}
            </button>
          )}
          <button disabled={locked || !d.canUndo} onClick={d.undo}>
            Undo
          </button>
          <button disabled={locked || !d.canRedo} onClick={d.redo}>
            Redo
          </button>
        </div>
      )}
      <div className="rowTools">
        {!compact && (
          <MotionChoice
            label="Resume template"
            value={body.template}
            onChange={(value) =>
              edit({
                ...body,
                template: value === "classic" ? "classic" : "modern",
              })
            }
            options={[
              {
                value: "classic",
                label: "Classic",
                preview: "/sample-classic.png",
                caption: "Traditional serif",
              },
              {
                value: "modern",
                label: "Modern",
                preview: "/sample-modern.png",
                caption: "Clean sans serif",
              },
            ]}
          />
        )}
        {(["pdf", "docx"] as const).map((kind) => (
          <button
            key={kind}
            disabled={locked || downloading || original}
            className="primary"
            onClick={() => download(kind)}
          >
            Download {kind.toUpperCase()}
          </button>
        ))}
        {gate && (
          <section className="downloadGate" role="alert">
            <strong>You’ve used your free download.</strong>
            <p>
              Create an account to keep this resume, or sign in to download it
              again.
            </p>
            <a
              className="action primary"
              href={
                "/account/#register&doc=" + doc.id + "&version=" + doc.version
              }
            >
              Create account
            </a>
            <a
              className="action"
              href={"/account/#doc=" + doc.id + "&version=" + doc.version}
            >
              Sign in
            </a>
          </section>
        )}
        {exportError && <p role="alert">{exportError}</p>}
      </div>
      {compact ? (
        <div className="rowTools">
          <button aria-pressed={original} onClick={() => show(!original)}>
            {original ? "Show tailored" : "Compare original"}
          </button>
          <a href={"/editor/#" + doc.id}>Edit resume</a>
          <a href={"/jobs/#" + doc.job_id}>Match details</a>
        </div>
      ) : (
        <>
          <div className="rowTools">
            <button
              disabled={locked}
              onClick={() => {
                history.replaceState(null, "", "/editor/");
                location.reload();
              }}
            >
              My resumes
            </button>
            <h1>{doc.name}</h1>
          </div>
          <div className="rowTools">
            <button aria-label="Undo" disabled={!d.canUndo} onClick={d.undo}>
              <Undo2 />
            </button>
            <button aria-label="Redo" disabled={!d.canRedo} onClick={d.redo}>
              <Redo2 />
            </button>
            <MotionChoice
              label="Version history"
              value={String(doc.version)}
              disabled={locked}
              onChange={(value) => {
                if (confirm("Restore version " + value + " as a new version?"))
                  void d.restore(Number(value));
              }}
              options={Array.from({ length: doc.version }, (_, i) => ({
                value: String(doc.version - i),
                label: (i ? "Restore" : "Current") + " v" + (doc.version - i),
              }))}
            />
            <button
              aria-pressed={original}
              onClick={() => {
                show(!original);
                view(true);
              }}
            >
              {original ? "Show current" : "Compare original"}
            </button>
            <button
              className="mobileView"
              onClick={() => {
                view(!preview);
                if (!preview) requestAnimationFrame(() => reveal(active));
              }}
            >
              {preview ? "Edit" : "Preview"}
            </button>
          </div>
        </>
      )}
      {d.issue && (
        <div role="alert" className="panel">
          {d.issue === "conflict" ? (
            <>
              Another version may exist. Your edits are still visible.{" "}
              <button
                disabled={d.busy}
                onClick={() => {
                  if (confirm("Discard unsaved changes?")) void d.reload(false);
                }}
              >
                Load latest
              </button>
              <button
                disabled={d.busy}
                onClick={() => {
                  if (
                    confirm(
                      "Save your current text over the latest version? Its history is retained.",
                    )
                  )
                    void d.reload(true);
                }}
              >
                Keep my edits
              </button>
            </>
          ) : (
            <>
              {d.issue}
              <button onClick={d.retry}>Retry save</button>
            </>
          )}
        </div>
      )}
      <div className={"editing " + (preview ? "previewing" : "")}>
        {!compact && (
          <section
            className="panel editFields"
            ref={panel}
            tabIndex={-1}
            aria-label="Resume sections"
          >
            <div className="saveDock">
              <span role="status">
                {locked ? (
                  <>
                    {d.issue
                      ? "Not saved"
                      : d.busy
                        ? "Saving…"
                        : "Unsaved edits"}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    Saved · v{doc.version}
                  </>
                )}
              </span>
              <button
                className="primary"
                disabled={!d.dirty || d.busy || !!d.issue}
                onClick={d.saveNow}
              >
                <Save size={15} />
                Save now
              </button>
            </div>
            {active && (
              <button className="allSections" onClick={() => choose(null)}>
                <ArrowLeft size={16} />
                All sections
              </button>
            )}
            <h2>{active ? names[active] : "Resume sections"}</h2>
            <p className="autosaveNote">
              Edits autosave to this copy in My resumes. Your profile stays
              unchanged.
            </p>
            <motion.div
              key={active ?? "list"}
              initial={reduced ? false : { opacity: 0, x: active ? 8 : -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.16 }}
            >
              {!active && (
                <button
                  className="sectionLink"
                  onClick={() => choose("contact")}
                >
                  Contact & links
                  <ChevronRight size={17} />
                </button>
              )}
              {active === "contact" && (
                <>
                  {(
                    [
                      "name",
                      "email",
                      "phone",
                      "location",
                      "github",
                      "linkedin",
                      "website",
                    ] as const
                  ).map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        maxLength={
                          ["github", "linkedin", "website"].includes(k)
                            ? 500
                            : 180
                        }
                        value={contact[k] ?? ""}
                        onChange={(e) =>
                          edit({
                            ...body,
                            content: {
                              facts,
                              contact: {
                                ...contact,
                                [k]:
                                  e.target.value || (k === "email" ? null : ""),
                              },
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </>
              )}
              {!active && (
                <button
                  className="orderButton"
                  onClick={() =>
                    edit({
                      ...body,
                      content: {
                        contact,
                        facts: [
                          ...doc.proposal.facts.map((p) =>
                            facts.find((f) => f.id === p.id)!,
                          ),
                          ...facts.filter(
                            (f) =>
                              !doc.proposal.facts.some((p) => p.id === f.id),
                          ),
                        ],
                      },
                    })
                  }
                >
                  Apply suggested order
                </button>
              )}
              {sections.map((key, i) =>
                active && active !== key ? null : (
                  <section
                    key={key}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const source = sections.find(
                        (k) => k === e.dataTransfer.getData("text/plain"),
                      );
                      if (source) move(source, i);
                    }}
                  >
                    {!active && (
                      <div className="rowTools sectionChoice">
                        <button
                          className="sectionLink"
                          onClick={() => choose(key)}
                          draggable
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text/plain", key)
                          }
                        >
                          {names[key]}{" "}
                          <small>
                            {facts.filter((f) => f.section === key).length}
                          </small>
                          <ChevronRight size={16} />
                        </button>
                        <button
                          aria-label={"Move " + key + " up"}
                          disabled={!i}
                          onClick={() => move(key, i - 1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          aria-label={"Move " + key + " down"}
                          disabled={i === sections.length - 1}
                          onClick={() => move(key, i + 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </div>
                    )}
                    {active === key &&
                      facts
                        .filter((f) => f.section === key)
                        .map((f) => {
                          const fields = skillFields(f);
                          const base =
                            doc.baseline.facts.find((x) => x.id === f.id) ??
                            doc.proposal.facts.find((x) => x.id === f.id) ??
                            f;
                          const proposed =
                            doc.proposal.facts.find((x) => x.id === f.id) ?? f;
                          const changed =
                            proposed.title !== base.title ||
                            proposed.details !== base.details;
                          const accepted =
                            changed &&
                            (base.title === proposed.title ||
                              f.title === proposed.title) &&
                            (base.details === proposed.details ||
                              f.details === proposed.details);
                          return (
                            <article key={f.id}>
                              <label>
                                {key === "skill" ? "Category title" : "Title"}
                                <input
                                  required
                                  maxLength={180}
                                  value={fields.title}
                                  onChange={(e) =>
                                    patch(f.id, {
                                      ...fields,
                                      title: e.target.value,
                                    })
                                  }
                                />
                              </label>
                              {f.section === "project" && (
                                <label>
                                  Project URL
                                  <input
                                    maxLength={500}
                                    placeholder="https://example.com/project"
                                    value={f.url ?? ""}
                                    onChange={(e) =>
                                      patch(f.id, { url: e.target.value })
                                    }
                                  />
                                </label>
                              )}
                              <label>
                                {key === "skill"
                                  ? "Skills, separated by commas"
                                  : "Bullet points, one per line"}
                                <textarea
                                  rows={3}
                                  maxLength={3000}
                                  value={fields.details}
                                  onChange={(e) =>
                                    patch(f.id, {
                                      ...fields,
                                      details: e.target.value,
                                    })
                                  }
                                />
                              </label>
                              {changed &&
                                !accepted &&
                                !body.rejected.includes(f.id) && (
                                  <div className="suggest">
                                    <strong>Suggested wording</strong>
                                    <p>
                                      {proposed.title !== base.title
                                        ? proposed.title
                                        : proposed.details}
                                    </p>
                                    <div className="rowTools">
                                      <button
                                        onClick={() =>
                                          patch(f.id, {
                                            title:
                                              proposed.title === base.title
                                                ? f.title
                                                : proposed.title,
                                            details:
                                              proposed.details === base.details
                                                ? f.details
                                                : proposed.details,
                                          })
                                        }
                                      >
                                        Accept
                                      </button>
                                      <button
                                        onClick={() => patch(f.id, {}, true)}
                                      >
                                        Reject
                                      </button>
                                    </div>
                                  </div>
                                )}
                              {accepted && <small>Suggestion accepted</small>}
                              {body.rejected.includes(f.id) && (
                                <button onClick={() => patch(f.id, {})}>
                                  Revisit suggestion
                                </button>
                              )}
                            </article>
                          );
                        })}
                  </section>
                ),
              )}
            </motion.div>
          </section>
        )}
        <section className={compact ? "docPane" : "docPane studioPane"}>
          <div className="paperTools">
            <span>
              <Eye size={16} />
              {original ? "Approved original" : "Live preview"}
            </span>
            {!compact && (
              <div role="group" aria-label="Preview zoom">
                <button
                  aria-label="Zoom out"
                  disabled={zoom <= 75}
                  onClick={() => setZoom(zoom - 25)}
                >
                  <Minus size={16} />
                </button>
                <button
                  aria-label="Fit to width"
                  title="Fit to width"
                  onClick={() => setZoom(100)}
                >
                  <Scan size={15} />
                  <span aria-live="polite">{zoom}%</span>
                </button>
                <button
                  aria-label="Zoom in"
                  disabled={zoom >= 150}
                  onClick={() => setZoom(zoom + 25)}
                >
                  <Plus size={16} />
                </button>
              </div>
            )}
          </div>
          <div
            ref={canvas}
            className={compact ? undefined : "paperCanvas"}
            tabIndex={compact ? undefined : 0}
            aria-label="Resume preview"
            role="region"
          >
            <div
              className={compact ? undefined : "paperScale"}
              style={{ width: zoom + "%" }}
            >
              <article className={"document " + body.template}>
                <header
                  data-part="contact"
                  data-current={active === "contact" && !original}
                >
                  {shortcut("contact")}
                  <h2>{displayed.contact.name || "Your name"}</h2>
                  {[
                    [
                      displayed.contact.email,
                      displayed.contact.phone,
                      displayed.contact.location,
                    ],
                    [
                      displayed.contact.github,
                      displayed.contact.linkedin,
                      displayed.contact.website,
                    ],
                  ].map(
                    (line, i) =>
                      line.some(Boolean) && (
                        <p className="resumeContact" key={i}>
                          {line.filter(Boolean).join(" · ")}
                        </p>
                      ),
                  )}
                </header>
                {!!summaries.length && (
                  <section
                    data-part="goal"
                    data-current={active === "goal" && !original}
                  >
                    {shortcut("goal")}
                    <h3>Summary</h3>
                    {summaries.map((f) => (
                      <p key={f.id}>{f.details}</p>
                    ))}
                  </section>
                )}
                {Array.from(new Set(remaining.map((f) => f.section))).map(
                  (key) => (
                    <section
                      key={key}
                      data-part={key}
                      data-current={active === key && !original}
                    >
                      {key !== "goal" || !summaries.length
                        ? shortcut(key)
                        : null}
                      <h3>
                        {
                          {
                            employment: "Experience",
                            skill: "Skills",
                            project: "Projects",
                            goal: "Profile",
                            education: "Education",
                            certification: "Certifications",
                            achievement: "Achievements",
                          }[key]
                        }
                      </h3>
                      {remaining
                        .filter((f) => f.section === key)
                        .map((f) => {
                          if (f.section === "skill")
                            return (
                              <p key={f.id}>
                                {f.title === "Skills" && f.details
                                  ? f.details
                                  : f.details
                                    ? f.title.replace(/:$/, "") +
                                      ": " +
                                      f.details
                                        .split("\n")
                                        .filter(Boolean)
                                        .join(", ")
                                    : f.title}
                              </p>
                            );
                          const base = doc.baseline.facts.find(
                            (o) => o.id === f.id,
                          );
                          return (
                            <div
                              key={f.id}
                              className={
                                base &&
                                (base.title !== f.title ||
                                  base.details !== f.details)
                                  ? "edited"
                                  : ""
                              }
                            >
                              <strong>
                                {[f.degree, f.title].filter(Boolean).join(", ")}
                              </strong>
                              <p className="resumeMeta">
                                {[
                                  f.organization,
                                  [f.start, f.end].filter(Boolean).join(" – "),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                              {f.url && <p className="resumeMeta">{f.url}</p>}
                              {f.stack && (
                                <p className="resumeMeta">
                                  Technologies: {f.stack}
                                </p>
                              )}
                              <ul>
                                {f.details
                                  .split("\n")
                                  .filter(Boolean)
                                  .map((line, j) => (
                                    <li key={j}>{line}</li>
                                  ))}
                              </ul>
                            </div>
                          );
                        })}
                    </section>
                  ),
                )}
              </article>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
