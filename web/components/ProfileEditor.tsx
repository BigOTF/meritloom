"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Link2,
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
  github: "GitHub URL",
  linkedin: "LinkedIn URL",
  website: "Website URL",
};
const empty: Content = {
  contact: {
    name: "",
    email: null,
    phone: "",
    location: "",
    github: "",
    linkedin: "",
    website: "",
  },
  facts: [],
};

type Section = "contact" | Fact["section"];
const entries = Object.entries(sections) as [Fact["section"], string][];

export default function ProfileEditor({
  initial,
  proposal,
  imported,
  startReview = false,
  onSaved,
}: {
  startReview?: boolean;
  onSaved?: (profile: Profile | null) => void;
  imported?: number;
  initial: Profile | null;
  proposal?: Content;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [data, setData] = useState<Content>(
    proposal ?? initial?.content ?? empty,
  );
  const [section, select] = useState<Section>("contact");
  const [review, setReview] = useState(Boolean(proposal) || startReview);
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
  const intake = imported !== undefined;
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
  const skills = data.facts.filter((f) => f.section === "skill");
  const skillsField = (
    <SkillField
      items={skills.map((f) => ({
        id: f.id,
        value: f.title === "Skills" && f.details ? f.details : f.title,
      }))}
      onChange={(id, value) => {
        if (!id) {
          if (data.facts.length >= 150) {
            setError("You have reached 150 entries.");
            return;
          }
          setData({
            ...data,
            facts: [
              ...data.facts,
              {
                id: crypto.randomUUID(),
                title: value,
                section: "skill",
                details: "",
                organization: "",
                degree: "",
                url: "",
                stack: "",
                source: "manual",
              },
            ],
          });
          return;
        }
        if (!value) {
          setData({ ...data, facts: data.facts.filter((f) => f.id !== id) });
          return;
        }
        const fact = skills.find((f) => f.id === id);
        update(
          id,
          fact?.title === "Skills" && fact.details
            ? { details: value }
            : { title: value },
        );
      }}
    />
  );
  function stackField(f: Fact) {
    return (
      <SkillField
        stack
        items={[{ id: f.id, value: f.stack ?? "" }]}
        onChange={(_, stack) => update(f.id, { stack })}
      />
    );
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
          degree: "",
          url: "",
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
        onSaved?.(null);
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
                ? "Check your email, website and project URLs, titles and dates."
                : "Unable to save. Your edits are still here.",
        );
        return;
      }
      setSaved(result.data);
      onSaved?.(result.data);
      setData(result.data.content);
      if (intake && review) {
        if (action === "save") {
          const { id, version } = result.data;
          setError("Draft saved. Retry approval to continue.");
          const approval = await api.POST("/api/profile/approve", {
            body: { id, version },
          });
          if (!approval.data) return;
          setError("");
          setSaved(approval.data);
          setData(approval.data.content);
        }
        router.push("/dashboard/chat/");
        return;
      }
      setNotice(action === "approve" ? "Profile approved." : "Draft saved.");
    } catch {
      setError((previous) => previous || "Request failed. Please try again.");
    } finally {
      setPending(null);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (intake && !review) {
      setReview(true);
      return;
    }
    void persist("save");
  }
  return (
    <div
      className={
        intake || startReview ? "careerDesk resumeIntake" : "careerDesk"
      }
    >
      <section className="profileTop">
        <div>
          <p className="kicker">Your workspace</p>
          <h1>{intake ? "Your resume" : "Career profile"}</h1>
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
              <PenLine size={18} /> {intake ? "Edit resume" : "Edit profile"}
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
                  ? intake
                    ? "Resume preview"
                    : "Review your profile"
                  : section === "contact"
                    ? "Contact details"
                    : sections[section]}
              </h2>
              {review ? (
                <>
                  <p>
                    {intake
                      ? "Check the details below. Saving approves this resume for tailoring."
                      : "Check your details before approval. Select a section to edit it."}
                  </p>
                  {intake && !!imported && dirty && (
                    <p className="replaceJobs">
                      Saving replaces {imported} previous resume entries and
                      their edits. Manual and interview entries are included
                      below.
                    </p>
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
                            ["github", Link2],
                            ["linkedin", Link2],
                            ["website", Link2],
                          ] as const
                        ).map(
                          ([key, Icon]) =>
                            data.contact[key] && (
                              <span
                                key={key}
                                style={{
                                  overflowWrap: "anywhere",
                                  minWidth: 0,
                                }}
                              >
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
                        {key === "skill" ? (
                          <>
                            {skillsField}
                            {skills.some((f) => f.evidence) && (
                              <details>
                                <summary>
                                  <FileText size={14} /> Original skill excerpts{" "}
                                  <ChevronDown size={14} />
                                </summary>
                                {skills.map(
                                  (f) =>
                                    f.evidence && (
                                      <p key={f.id}>{f.evidence}</p>
                                    ),
                                )}
                              </details>
                            )}
                          </>
                        ) : (
                          facts.map((f) => (
                            <article key={f.id}>
                              <strong>
                                {[f.degree, f.title]
                                  .filter(Boolean)
                                  .join(", ") || "Untitled entry"}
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
                              {f.stack && stackField(f)}
                              {["employment", "project", "education"].includes(
                                f.section,
                              ) && f.details ? (
                                <ul className="profileBullets">
                                  {f.details
                                    .split("\n")
                                    .filter((line) => line.trim())
                                    .map((line, i) => (
                                      <li key={i}>
                                        {line.replace(/^\s*[-•*]\s+/, "")}
                                      </li>
                                    ))}
                                </ul>
                              ) : (
                                <p className="detail">{f.details}</p>
                              )}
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
                          ))
                        )}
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
                        maxLength={
                          ["github", "linkedin", "website"].includes(k)
                            ? 500
                            : 180
                        }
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
                  {section === "skill" ? (
                    skillsField
                  ) : (
                    <>
                      {!current.length && (
                        <p>
                          No entries yet. Add one now or leave this section
                          blank.
                        </p>
                      )}
                      {current.map((f, i) => (
                        <article key={f.id}>
                          <label>
                            {section === "employment"
                              ? "Job title"
                              : section === "project"
                                ? "Project name"
                                : section === "education"
                                  ? "Name"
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
                          {section === "project" && (
                            <label>
                              Project URL
                              <input
                                maxLength={500}
                                placeholder="https://example.com/project"
                                value={f.url ?? ""}
                                onChange={(e) =>
                                  update(f.id, { url: e.target.value })
                                }
                              />
                            </label>
                          )}
                          {section !== "goal" && (
                            <>
                              {section === "education" && (
                                <label>
                                  Degree
                                  <input
                                    maxLength={180}
                                    value={f.degree ?? ""}
                                    placeholder="e.g. B.Tech"
                                    onChange={(e) =>
                                      update(f.id, { degree: e.target.value })
                                    }
                                  />
                                </label>
                              )}
                              <label>
                                {section === "employment"
                                  ? "Company"
                                  : section === "education"
                                    ? "School"
                                    : "Organization or school"}
                                <input
                                  maxLength={180}
                                  value={f.organization}
                                  onChange={(e) =>
                                    update(f.id, {
                                      organization: e.target.value,
                                    })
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
                                        end: e.target.checked
                                          ? "Present"
                                          : null,
                                      })
                                    }
                                  />
                                  I currently work here
                                </label>
                              )}
                            </>
                          )}
                          {(section === "employment" ||
                            section === "project") &&
                            stackField(f)}
                          <label>
                            {section === "employment"
                              ? "Job description"
                              : section === "education"
                                ? "Achievements"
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
                </>
              )}
              {!intake && review && saved && !dirty && (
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
              {intake && !review ? (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setReview(true);
                    window.scrollTo(0, 0);
                  }}
                >
                  Preview resume <ArrowRight size={17} />
                </button>
              ) : dirty ? (
                <button
                  disabled={busy || !data.facts.length}
                  className="primary"
                >
                  {pending === "save" ? spinner : <Save size={17} />}
                  {pending === "save"
                    ? intake
                      ? "Saving resume…"
                      : "Saving draft…"
                    : intake
                      ? "Save resume & continue"
                      : "Save draft"}
                </button>
              ) : approved ? (
                <Link className="action primary" href="/dashboard/chat/">
                  Tailor to a job <ArrowRight size={17} />
                </Link>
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
