"use client";
import { useState, useEffect, FormEvent } from "react";
import { Plus, Trash2, Check, ArrowRight, PenLine } from "lucide-react";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { Feedback } from "./Feedback";

type Profile = components["schemas"]["Profile"];
type Fact = components["schemas"]["Fact"];
type Content = Profile["content"];
const sections: Record<Fact["section"], string> = {
  employment: "Work experience",
  education: "Education",
  project: "Projects",
  skill: "Skills",
  achievement: "Achievements",
  certification: "Certifications",
  goal: "Career goals",
};
const labels = {
  name: "Full name",
  email: "Email address",
  phone: "Phone",
  location: "Location",
};
const empty: Content = {
  contact: { name: "", email: null, phone: "", location: "" },
  facts: [],
};
const datePattern = "[12][0-9]{3}(-0[1-9]|-1[0-2])?";
type Section = "contact" | Fact["section"];
const entries = Object.entries(sections) as [Fact["section"], string][];

export default function ProfileEditor({
  initial,
  proposal,
}: {
  initial: Profile | null;
  proposal?: Content;
}) {
  const [saved, setSaved] = useState(initial);
  const [data, setData] = useState<Content>(
    proposal ?? initial?.content ?? empty,
  );
  const [section, select] = useState<Section>("contact");
  const [review, setReview] = useState(Boolean(proposal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = data !== (saved?.content ?? empty);
  const approved = saved && saved.version === saved.approved_version;
  const current = data.facts.filter((f) => f.section === section);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function update(id: string, changes: Partial<Fact>) {
    setData({
      ...data,
      facts: data.facts.map((f) => (f.id === id ? { ...f, ...changes } : f)),
    });
  }
  function add() {
    if (section === "contact") return;
    setData({
      ...data,
      facts: [
        ...data.facts,
        {
          id: crypto.randomUUID(),
          section,
          title: "",
          details: "",
          organization: "",
          source: "manual",
        },
      ],
    });
  }
  async function persist(action: "save" | "approve" | "delete") {
    const ref = saved ? { id: saved.id, version: saved.version } : null;
    if (action === "approve" && (!ref || dirty || !review)) return;
    if (
      action === "delete" &&
      (!ref ||
        !window.confirm(
          "Permanently delete your profile, approved revisions and all associated resumes?",
        ))
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (action === "delete" && ref) {
        const result = await api.DELETE("/api/profile", { body: ref });
        if (!result.response.ok) throw new Error();
        setSaved(null);
        setData(empty);
        select("contact");
        setReview(false);
        setNotice("Profile deleted.");
        return;
      }
      const invalid = data.facts.find(
        (f) =>
          !f.title.trim() ||
          [f.start, f.end].some(
            (d) => d && !new RegExp("^" + datePattern + "$").test(d),
          ) ||
          (f.start &&
            f.end &&
            f.start > (f.end.length === 4 ? f.end + "-12" : f.end)),
      );
      if (invalid) {
        select(invalid.section);
        setError(
          "Give every entry a title and check the date range. Use YYYY or YYYY-MM.",
        );
        return;
      }
      const result =
        action === "approve" && ref
          ? await api.POST("/api/profile/approve", { body: ref })
          : ref
            ? await api.PUT("/api/profile", { body: { ...ref, content: data } })
            : await api.POST("/api/profile", { body: data });
      if (!result.data) {
        const status = result.response.status;
        setError(
          status === 409
            ? "A newer draft exists. Copy your edits before reloading."
            : status === 401
              ? "Session expired. Sign in again in another tab."
              : status === 422
                ? "Check your contact email, titles and dates."
                : "Unable to save. Your edits are still here.",
        );
        return;
      }
      setSaved(result.data);
      setData(result.data.content);
      setNotice(action === "approve" ? "Profile approved." : "Draft saved.");
    } catch {
      setError("Request failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void persist("save");
  }
  return (
    <>
      <section className="profileTop">
        <div>
          <p className="kicker">Your workspace</p>
          <h1>Career profile</h1>
          <p>
            {dirty
              ? "Unsaved changes"
              : approved
                ? "Approved · Version " + saved.version
                : saved
                  ? "Draft · Version " + saved.version
                  : "Start with your contact details or choose any section."}
          </p>
        </div>
        <button
          className="dark"
          disabled={busy}
          onClick={() => setReview(!review)}
        >
          {review ? (
            <>
              <PenLine size={18} /> Edit profile
            </>
          ) : (
            <>
              Review profile <ArrowRight size={18} />
            </>
          )}
        </button>
      </section>
      <div className="profileGrid">
        <aside aria-label="Profile sections">
          {(
            [["contact", "Contact details"], ...entries] as [Section, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              disabled={busy}
              aria-current={!review && key === section ? "true" : undefined}
              onClick={() => {
                select(key);
                setReview(false);
                setError("");
                setNotice("");
              }}
            >
              {label}
              <span>
                {key === "contact" ? (
                  data.contact.name ? (
                    <Check size={16} />
                  ) : null
                ) : (
                  data.facts.filter((f) => f.section === key).length
                )}
              </span>
            </button>
          ))}
        </aside>
        <section className="panel record">
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              {review ? (
                <>
                  <h2>Review your profile</h2>
                  <p>
                    Only approve information you can stand behind. You can keep
                    editing a draft after approval.
                  </p>
                  <h3>{data.contact.name || "Contact details"}</h3>
                  <p>
                    {[
                      data.contact.email,
                      data.contact.phone,
                      data.contact.location,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {!data.facts.length && (
                    <p>Add at least one career entry before approval.</p>
                  )}
                  {entries.map(([key, label]) => {
                    const facts = data.facts.filter((f) => f.section === key);
                    return facts.length ? (
                      <section key={key}>
                        <h3>{label}</h3>
                        {facts.map((f) => (
                          <article key={f.id}>
                            {f.evidence && (
                              <details>
                                <summary>Original excerpt</summary>
                                {f.evidence}
                              </details>
                            )}
                            <strong>{f.title || "Untitled entry"}</strong>
                            <p>
                              {[
                                f.organization,
                                [f.start, f.end].filter(Boolean).join(" – "),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            <p className="detail">{f.details}</p>
                          </article>
                        ))}
                      </section>
                    ) : null;
                  })}
                  {!dirty && saved && !approved && data.facts.length > 0 && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => persist("approve")}
                    >
                      Approve this version
                    </button>
                  )}
                </>
              ) : section === "contact" ? (
                <>
                  <h2>Contact details</h2>
                  <p>Choose the information you want on your resume.</p>
                  {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
                    <label key={k}>
                      {labels[k]}
                      <input
                        type={k === "email" ? "email" : "text"}
                        value={data.contact[k] ?? ""}
                        maxLength={180}
                        onChange={(e) =>
                          setData({
                            ...data,
                            contact: {
                              ...data.contact,
                              [k]:
                                e.target.value || (k === "email" ? null : ""),
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </>
              ) : (
                <>
                  <h2>{sections[section]}</h2>
                  {!current.length && (
                    <p>
                      No entries yet. Add one now or leave this section blank.
                    </p>
                  )}
                  {current.map((f, i) => (
                    <article key={f.id}>
                      <label>
                        Title or name
                        <input
                          required
                          maxLength={180}
                          value={f.title}
                          onChange={(e) =>
                            update(f.id, { title: e.target.value })
                          }
                        />
                      </label>
                      {!["skill", "goal"].includes(section) && (
                        <>
                          <label>
                            Organization or school
                            <input
                              maxLength={180}
                              value={f.organization}
                              onChange={(e) =>
                                update(f.id, { organization: e.target.value })
                              }
                            />
                          </label>
                          <div className="dates">
                            {(["start", "end"] as const).map((k) => (
                              <label key={k}>
                                {k === "start" ? "Start" : "End"} date
                                <input
                                  placeholder="YYYY or YYYY-MM"
                                  pattern={datePattern}
                                  value={f[k] ?? ""}
                                  onChange={(e) =>
                                    update(f.id, {
                                      [k]: e.target.value || null,
                                    })
                                  }
                                />
                              </label>
                            ))}
                          </div>
                        </>
                      )}
                      <label>
                        Details
                        <textarea
                          rows={3}
                          maxLength={3000}
                          value={f.details}
                          onChange={(e) =>
                            update(f.id, { details: e.target.value })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="error"
                        aria-label={"Remove entry " + (i + 1)}
                        onClick={() =>
                          setData({
                            ...data,
                            facts: data.facts.filter(
                              (item) => item.id !== f.id,
                            ),
                          })
                        }
                      >
                        <Trash2 size={16} /> Remove
                      </button>
                    </article>
                  ))}
                  <button type="button" onClick={add}>
                    <Plus size={18} /> Add entry
                  </button>
                </>
              )}
              {dirty && <button className="primary">Save draft</button>}
              {review && saved && !dirty && (
                <button
                  className="error"
                  type="button"
                  onClick={() => persist("delete")}
                >
                  Delete profile
                </button>
              )}
            </fieldset>
          </form>
          <Feedback busy={busy} error={error} />
          <p role="status">{!dirty && notice}</p>
          {approved && !dirty && (
            <a className="action primary" href="/jobs/">
              Tailor to a job <ArrowRight size={17} />
            </a>
          )}
          {saved?.approved_version && !approved && (
            <small>
              Version {saved.approved_version} remains approved until you
              approve a new draft.
            </small>
          )}
        </section>
      </div>
    </>
  );
}
