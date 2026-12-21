import { useState } from "react";
import { ArrowUp, ArrowDown, Undo2, Redo2 } from "lucide-react";
import type { components } from "../lib/schema";
import SummaryStudio from "./SummaryStudio";
import { useDraft } from "../hooks/useDraft";
type S = components["schemas"];
type Section = S["Fact"]["section"];
export default function ResumeEditor({
  initial,
  compact = false,
}: {
  initial: S["Document"];
  compact?: boolean;
}) {
  const d = useDraft(initial);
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
          <select
            aria-label="Resume template"
            value={body.template}
            onChange={(e) =>
              edit({
                ...body,
                template: e.target.value === "classic" ? "classic" : "modern",
              })
            }
          >
            <option value="classic">Classic</option>
            <option value="modern">Modern</option>
          </select>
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
            <span role="status">
              {d.issue
                ? "Unsaved"
                : d.busy
                  ? "Saving…"
                  : d.dirty
                    ? "Editing…"
                    : "Saved · v" + doc.version}
            </span>
          </div>
          <div className="rowTools">
            <button aria-label="Undo" disabled={!d.canUndo} onClick={d.undo}>
              <Undo2 />
            </button>
            <button aria-label="Redo" disabled={!d.canRedo} onClick={d.redo}>
              <Redo2 />
            </button>
            <select
              aria-label="Version history"
              value={doc.version}
              disabled={locked}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (confirm("Restore version " + v + " as a new version?"))
                  void d.restore(v);
              }}
            >
              {Array.from({ length: doc.version }, (_, i) => (
                <option key={i} value={doc.version - i}>
                  {i ? "Restore" : "Current"} v{doc.version - i}
                </option>
              ))}
            </select>
            <button
              aria-pressed={original}
              onClick={() => {
                show(!original);
                view(true);
              }}
            >
              {original ? "Show current" : "Compare original"}
            </button>
            <button className="mobileView" onClick={() => view(!preview)}>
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
          <section className="panel editFields">
            <h2>Content</h2>
            <p>
              Edits stay in this resume. Check personal changes against your
              approved facts.
            </p>
            <details>
              <summary>Contact</summary>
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
                      ["github", "linkedin", "website"].includes(k) ? 500 : 180
                    }
                    value={contact[k] ?? ""}
                    onChange={(e) =>
                      edit({
                        ...body,
                        content: {
                          facts,
                          contact: {
                            ...contact,
                            [k]: e.target.value || (k === "email" ? null : ""),
                          },
                        },
                      })
                    }
                  />
                </label>
              ))}
            </details>
            <button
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
                        (f) => !doc.proposal.facts.some((p) => p.id === f.id),
                      ),
                    ],
                  },
                })
              }
            >
              Apply suggested order
            </button>
            {sections.map((key, i) => (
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
                <div className="rowTools">
                  <h3
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", key)
                    }
                  >
                    {key}
                  </h3>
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
                {facts
                  .filter((f) => f.section === key)
                  .map((f) => {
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
                          Title
                          <input
                            required
                            maxLength={180}
                            value={f.title}
                            onChange={(e) =>
                              patch(f.id, { title: e.target.value })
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
                          Bullet points, one per line
                          <textarea
                            rows={3}
                            maxLength={3000}
                            value={f.details}
                            onChange={(e) =>
                              patch(f.id, { details: e.target.value })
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
                                <button onClick={() => patch(f.id, {}, true)}>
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
            ))}
          </section>
        )}
        <section className="docPane">
          <p className="kicker">
            {original ? "Approved original" : "Live preview"}
          </p>
          <article className={"document " + body.template}>
            <h2>{displayed.contact.name || "Your name"}</h2>
            <p>
              {[
                displayed.contact.email,
                displayed.contact.phone,
                displayed.contact.location,
                displayed.contact.github,
                displayed.contact.linkedin,
                displayed.contact.website,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {!!summaries.length && (
              <section>
                <h3>Summary</h3>
                {summaries.map((f) => (
                  <p key={f.id}>{f.details}</p>
                ))}
              </section>
            )}
            {Array.from(new Set(remaining.map((f) => f.section))).map((key) => (
              <section key={key}>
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
                            : [f.title, f.details].filter(Boolean).join(" ")}
                        </p>
                      );
                    const base = doc.baseline.facts.find((o) => o.id === f.id);
                    return (
                      <div
                        key={f.id}
                        className={
                          base &&
                          (base.title !== f.title || base.details !== f.details)
                            ? "edited"
                            : ""
                        }
                      >
                        <strong>
                          {[f.degree, f.title].filter(Boolean).join(", ")}
                        </strong>
                        <p>
                          {[
                            f.organization,
                            [f.start, f.end].filter(Boolean).join(" – "),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {f.url && <p>{f.url}</p>}
                        {f.stack && <p>Technologies: {f.stack}</p>}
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
            ))}
          </article>
        </section>
      </div>
    </>
  );
}
