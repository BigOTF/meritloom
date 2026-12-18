"use client";
import { useState, useEffect, FormEvent } from "react";
import { Plus, Trash2, Check, ArrowRight, PenLine } from "lucide-react";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
import { motion, useReducedMotion } from "framer-motion";
import {
  UserRound,
  BriefcaseBusiness,
  GraduationCap,
  FolderKanban,
  Shapes,
  Trophy,
  Award,
  Target,
  Save,
  LoaderCircle,
  BadgeCheck,
  FileText,
  ChevronDown,
  Mail,
  Phone,
  MapPin,
  ClipboardCheck,
} from "lucide-react";
import "@fontsource-variable/manrope";
import { DateField, SkillField, datePattern } from "./ProfileFields";
import "./profile.css";
const icons = {
  contact: UserRound,
  employment: BriefcaseBusiness,
  education: GraduationCap,
  project: FolderKanban,
  skill: Shapes,
  achievement: Trophy,
  certification: Award,
  goal: Target,
};
type Action = "save" | "approve" | "delete";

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

type Section = "contact" | Fact["section"];
const entries = Object.entries(sections) as [Fact["section"], string][];

export default function ProfileEditor({
  initial,
  proposal,
  oldJobs = new Set<string>(),
}: {
  oldJobs?: Set<string>;
  initial: Profile | null;
  proposal?: Content;
}) {
  const [saved, setSaved] = useState(initial);
  const [data, setData] = useState<Content>(
    proposal ?? initial?.content ?? empty,
  );
  const [section, select] = useState<Section>("contact");
  const [review, setReview] = useState(Boolean(proposal));
  const [pending, setPending] = useState<Action | null>(null);
  const busy = !!pending;
  const reduced = useReducedMotion();
  const HeadingIcon = review ? ClipboardCheck : icons[section];
  const spinner = (
    <LoaderCircle size={18} className="motion-safe:animate-spin" />
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = data !== (saved?.content ?? empty);
  const approved = saved && saved.version === saved.approved_version;
  const canReplace =
    saved === initial &&
    data.facts.some((f) => oldJobs.has(f.id)) &&
    data.facts.some(
      (f) =>
        f.section === "employment" &&
        f.source === "resume" &&
        !initial?.content.facts.some((old) => old.id === f.id),
    );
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
          stack: "",
          source: "manual",
        },
      ],
    });
  }
  async function persist(action: Action) {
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
    setPending(action);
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
          [f.start, f.end === "Present" ? null : f.end].some(
            (d) => d && !new RegExp("^" + datePattern + "$").test(d),
          ) ||
          (f.start &&
            f.end &&
            f.start > (f.end.length === 4 ? f.end + "-12" : f.end)),
      );
      if (invalid) {
        select(invalid.section);
        setReview(false);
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
      setPending(null);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void persist("save");
  }
  return (
    <div className="careerDesk">
      <section className="profileTop">
        <div>
          <p className="kicker">Your workspace</p>
          <h1>Career profile</h1>
          <p className="draftState">
            {dirty ? (
              <PenLine size={14} />
            ) : approved ? (
              <BadgeCheck size={16} />
            ) : (
              <FileText size={15} />
            )}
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
          <h2>Profile sections</h2>
          {(
            [["contact", "Contact details"], ...entries] as [Section, string][]
          ).map(([key, label]) => {
            const Icon = icons[key];
            return (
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
                <Icon size={18} />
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
            );
          })}
        </aside>
        <section className="panel record">
          <form onSubmit={submit}>
            <motion.fieldset
              key={review ? "review" : section}
              initial={reduced ? false : { opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              disabled={busy}
            >
              <h2>
                <HeadingIcon size={23} />
                {review
                  ? "Review your profile"
                  : section === "contact"
                    ? "Contact details"
                    : sections[section]}
              </h2>
              {review ? (
                <>
                  <p>
                    Check your details before approval. Select a section to edit
                    it.
                  </p>
                  {canReplace && (
                    <div className="replaceJobs">
                      <p>
                        This draft includes {oldJobs.size} previously imported
                        work entries. If this CV covers your full work history,
                        you can remove those older imports. Manual entries stay.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Remove older imported jobs without an exact source match, including edits to them? This takes effect when you save.",
                            )
                          )
                            setData({
                              ...data,
                              facts: data.facts.filter(
                                (f) => !oldJobs.has(f.id),
                              ),
                            });
                        }}
                      >
                        Replace previous work imports
                      </button>
                    </div>
                  )}
                  <div className="identity">
                    <span aria-hidden="true">
                      {data.contact.name
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((word) => word.charAt(0))
                        .join("")
                        .toUpperCase() || <UserRound />}
                    </span>
                    <div>
                      <h3>{data.contact.name || "Contact details"}</h3>
                      <div className="contactRow">
                        {(
                          [
                            ["email", Mail],
                            ["phone", Phone],
                            ["location", MapPin],
                          ] as const
                        ).map(
                          ([key, Icon]) =>
                            data.contact[key] && (
                              <span key={key}>
                                <Icon size={14} />
                                {data.contact[key]}
                              </span>
                            ),
                        )}
                      </div>
                    </div>
                  </div>
                  {!data.facts.length && (
                    <p>Add at least one career entry before approval.</p>
                  )}
                  {entries.map(([key, label]) => {
                    const Icon = icons[key];
                    const facts = data.facts.filter((f) => f.section === key);
                    return facts.length ? (
                      <section key={key}>
                        <h3>
                          <Icon size={19} />
                          {label}
                        </h3>
                        {facts.map((f) => (
                          <article key={f.id}>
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
                            {f.evidence && (
                              <details>
                                <summary>
                                  <FileText size={14} />
                                  Original excerpt
                                  <ChevronDown size={14} />
                                </summary>
                                {f.evidence}
                              </details>
                            )}
                          </article>
                        ))}
                      </section>
                    ) : null;
                  })}
                </>
              ) : section === "contact" ? (
                <>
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
                  {!current.length && (
                    <p>
                      No entries yet. Add one now or leave this section blank.
                    </p>
                  )}
                  {current.map((f, i) => (
                    <article key={f.id}>
                      {section === "skill" ? (
                        <SkillField
                          value={f.title}
                          onChange={(title) => update(f.id, { title })}
                        />
                      ) : (
                        <label>
                          {section === "employment"
                            ? "Job title"
                            : section === "project"
                              ? "Project name"
                              : "Title or name"}
                          <input
                            required
                            placeholder={
                              section === "employment"
                                ? "e.g. Frontend engineer"
                                : "Enter a title"
                            }
                            maxLength={180}
                            value={f.title}
                            onChange={(e) =>
                              update(f.id, { title: e.target.value })
                            }
                          />
                        </label>
                      )}
                      {!["skill", "goal"].includes(section) && (
                        <>
                          <label>
                            {section === "employment"
                              ? "Company"
                              : "Organization or school"}
                            <input
                              maxLength={180}
                              value={f.organization}
                              onChange={(e) =>
                                update(f.id, { organization: e.target.value })
                              }
                            />
                          </label>
                          <div className="dates">
                            <DateField
                              label="Start date"
                              value={f.start ?? ""}
                              onChange={(date) =>
                                update(f.id, { start: date || null })
                              }
                            />
                            <DateField
                              label="End date"
                              disabled={f.end === "Present"}
                              value={f.end ?? ""}
                              onChange={(date) =>
                                update(f.id, { end: date || null })
                              }
                            />
                          </div>
                          {section === "employment" && (
                            <label className="ongoing">
                              <input
                                type="checkbox"
                                checked={f.end === "Present"}
                                onChange={(e) =>
                                  update(f.id, {
                                    end: e.target.checked ? "Present" : null,
                                  })
                                }
                              />
                              I currently work here
                            </label>
                          )}
                        </>
                      )}
                      <label>
                        {section === "employment"
                          ? "Job description"
                          : "Details"}
                        <textarea
                          className={
                            section === "employment"
                              ? "jobDescription"
                              : undefined
                          }
                          placeholder={
                            section === "employment"
                              ? "Describe what you did in this role. Start each responsibility on a new line."
                              : undefined
                          }
                          rows={section === "employment" ? 10 : 3}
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
              {review && saved && !dirty && (
                <button
                  className="error"
                  type="button"
                  onClick={() => persist("delete")}
                >
                  {pending === "delete" ? spinner : <Trash2 size={16} />}
                  {pending === "delete"
                    ? "Deleting profile…"
                    : "Delete profile"}
                </button>
              )}
            </motion.fieldset>
            <div className="deskActions" aria-live="polite">
              {error ? (
                <p role="alert" className="error">
                  {error}
                </p>
              ) : (
                !dirty &&
                notice && (
                  <p role="status">
                    <Check size={16} />
                    {notice}
                  </p>
                )
              )}
              {dirty ? (
                <button disabled={busy} className="primary">
                  {pending === "save" ? spinner : <Save size={17} />}
                  {pending === "save" ? "Saving draft…" : "Save draft"}
                </button>
              ) : approved ? (
                <a className="action primary" href="/jobs/">
                  Tailor to a job <ArrowRight size={17} />
                </a>
              ) : review && saved && data.facts.length > 0 ? (
                <button
                  disabled={busy}
                  type="button"
                  className="primary"
                  onClick={() => persist("approve")}
                >
                  {pending === "approve" ? spinner : <BadgeCheck size={18} />}
                  {pending === "approve"
                    ? "Approving profile…"
                    : "Approve this version"}
                </button>
              ) : null}
            </div>
          </form>
          {saved?.approved_version && !approved && (
            <small>
              Version {saved.approved_version} remains approved until you
              approve a new draft.
            </small>
          )}
        </section>
      </div>
    </div>
  );
}
