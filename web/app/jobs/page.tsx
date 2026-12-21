"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, FormEvent } from "react";
import { ArrowRight, Trash2 } from "lucide-react";
import { Brand } from "../../components/Landing";
import { Feedback } from "../../components/Feedback";
import ProfileEditor from "../../components/ProfileEditor";
import MatchReport from "../../components/MatchReport";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import "./jobs.css";

type S = components["schemas"];
type Provider = "auto";
type Result = { context: S["Context"]; comparison: S["Comparison"] };

async function compare(job_id: string, provider?: Provider): Promise<Result> {
  const path = { job_id };
  const match = await api.GET("/api/jobs/{job_id}/match", { params: { path } });
  if (!match.data)
    throw new Error(
      match.response.status === 401
        ? "Sign in to open this job."
        : "Check the saved job and approve your profile before comparing.",
    );
  const context = match.data;
  const { revision, profile_id } = context;
  const r = await api.POST("/api/jobs/{job_id}/tailor", {
    params: { path, query: { revision, profile_id, provider } },
  });
  const comparison = r.data;
  if (
    !comparison ||
    comparison.job_id !== job_id ||
    comparison.profile_id !== profile_id ||
    comparison.revision !== revision ||
    comparison.before.version !== comparison.after.version
  )
    throw new Error("The snapshots do not match. Refresh the analysis.");
  function counts(values: number[]): [number, number] {
    if (values.length !== 2 || !values.every(Number.isInteger))
      throw new Error("Incomplete concept counts.");
    return [values[0], values[1]];
  }
  const { before, after } = comparison;
  return {
    context,
    comparison: {
      ...comparison,
      before: { ...before, concept_counts: counts(before.concept_counts) },
      after: { ...after, concept_counts: counts(after.concept_counts) },
    },
  };
}

export default function JobsPage() {
  const router = useRouter();
  const [id, setId] = useState("");
  const [result, show] = useState<Result>();
  const [task, setTask] = useState("Opening your job match…");
  const pending = !!task;
  const [error, fail] = useState("");
  const [provider, select] = useState<Provider>();
  const [draft, review] = useState<{
    profile: S["Profile"];
    fact: S["Fact"];
  }>();
  useEffect(() => {
    let active = true;
    const saved = location.hash.slice(1);
    Promise.resolve().then(async () => {
      if (!active) return;
      if (!/^[a-f0-9-]{36}$/i.test(saved)) {
        setTask("");
        return;
      }
      setId(saved);
      try {
        const data = await compare(saved);
        if (active) show(data);
      } catch {
        if (active)
          fail(
            "Could not reopen the comparison. Check your account and approved profile.",
          );
      } finally {
        if (active) setTask("");
      }
    });
    return () => {
      active = false;
    };
  }, []);
  async function run(label: string, work: () => Promise<void>) {
    setTask(label);
    fail("");
    try {
      await work();
    } catch (e) {
      fail(
        e instanceof Error && !(e instanceof TypeError)
          ? e.message
          : "Connection lost. Please retry.",
      );
    } finally {
      setTask("");
    }
  }
  function clearJob() {
    history.replaceState(null, "", "/jobs/");
    setId("");
    show(undefined);
    select(undefined);
    fail("");
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    void run("Checking your profile and job description…", async () => {
      const p = await api.GET("/api/profile");
      if (!p.data?.approved_version)
        throw new Error(
          p.response.status === 401
            ? "Sign in before saving a job."
            : "Approve a career profile before saving a job.",
        );
      const response = await api.POST("/api/jobs", {
        body: {
          title: String(data.get("title")),
          company: String(data.get("company")),
          description: String(data.get("description")),
          provider,
        },
      });
      if (!response.data)
        throw new Error(
          "Check your job description or retry with local analysis.",
        );
      const jobId = response.data.id;
      history.replaceState(null, "", "#" + jobId);
      setId(jobId);
      show(await compare(jobId, provider));
    });
  }
  function follow(index: number, answer: string) {
    void run("Preparing your answer for review…", async () => {
      if (!result) return;
      const { context } = result;
      const r = await api.POST("/api/jobs/{job_id}/follow-up", {
        params: { path: { job_id: id } },
        body: { index, revision: context.revision, answer },
      });
      if (!r.data) throw new Error("Refresh the comparison before answering.");
      const p = await api.GET("/api/profile");
      if (
        !p.data ||
        p.data.id !== context.profile_id ||
        p.data.approved_version !== context.revision
      )
        throw new Error("Profile changed. Refresh the comparison.");
      review({ profile: p.data, fact: r.data });
      window.scrollTo(0, 0);
    });
  }
  if (draft)
    return (
      <main className="wrap">
        <Brand />
        <p className="panel">
          Review the new entry and any existing draft edits. Save the draft and
          approve it to include the changes.{" "}
          <button
            className="underline"
            onClick={(e) => {
              e.preventDefault();
              location.reload();
            }}
          >
            Reopen comparison
          </button>
        </p>
        <ProfileEditor
          initial={draft.profile}
          proposal={{
            ...draft.profile.content,
            facts: [...draft.profile.content.facts, draft.fact],
          }}
        />
      </main>
    );
  return (
    <main className="wrap jobs">
      <header className="bar">
        <Brand />
        <Link className="action" href="/dashboard/resume/">
          My profile
        </Link>
      </header>
      <section className="jobIntro">
        <p className="kicker">Job workspace</p>
        <h1>{result?.context.job.title || "Match a job"}</h1>
        <p>
          {result
            ? [
                result.context.job.company,
                "Approved profile v" + result.context.revision,
                result.comparison.mode,
              ]
                .filter(Boolean)
                .join(" · ")
            : "Compare a job description with evidence from your approved career profile."}
        </p>
      </section>
      <Feedback label={task} busy={pending} error={error} />
      {error && (
        <Link className="underline" href="/account/">
          Account and sign-in
        </Link>
      )}
      {pending && !result && id ? null : !id ? (
        <form className="panel brief" onSubmit={submit}>
          <fieldset disabled={pending}>
            <div className="dates">
              <label>
                Job title (optional)
                <input name="title" maxLength={150} />
              </label>
              <label>
                Company (optional)
                <input name="company" maxLength={150} />
              </label>
            </div>
            <label>
              Job description
              <textarea
                required
                name="description"
                rows={8}
                maxLength={16000}
                placeholder="Paste requirements, responsibilities and preferred skills…"
              />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                style={{ width: "auto" }}
                type="checkbox"
                checked={!!provider}
                onChange={(e) => select(e.target.checked ? "auto" : undefined)}
              />{" "}
              Use AI to refine my matches
            </label>
            <p>
              {provider
                ? "By continuing, you send the posting and selected career excerpts to Groq or Google Gemini for classification and ranking. Remove private information first. Free services may use inputs for training."
                : "No text leaves Meritloom for AI processing in local mode."}{" "}
              This saves the posting in your workspace.
            </p>
            <button className="primary">
              Save and compare <ArrowRight size={18} />
            </button>
          </fieldset>
        </form>
      ) : (
        <>
          <div className="jobTools">
            <button
              disabled={pending}
              onClick={() =>
                run("Refreshing your match…", async () =>
                  show(await compare(id)),
                )
              }
            >
              Refresh locally
            </button>
            <Link
              href="/jobs/"
              onClick={(e) => {
                e.preventDefault();
                clearJob();
              }}
              className="action"
            >
              New job
            </Link>
            <button
              disabled={pending}
              onClick={() => {
                if (
                  confirm(
                    "Delete this job and all associated resumes and versions?",
                  )
                )
                  void run("Deleting job and resumes…", async () => {
                    const r = await api.DELETE("/api/jobs/{job_id}", {
                      params: { path: { job_id: id } },
                    });
                    if (!r.response.ok)
                      throw new Error("Unable to delete this job.");
                    clearJob();
                  });
              }}
            >
              <Trash2 size={16} /> Delete job and resumes
            </button>
          </div>
          {result && (
            <button
              className="primary"
              disabled={pending}
              onClick={() =>
                run("Creating your editable resume…", async () => {
                  const { revision, profile_id } = result.context;
                  const r = await api.POST("/api/documents", {
                    body: {
                      job_id: id,
                      revision,
                      profile_id,
                      request_id: crypto.randomUUID(),
                    },
                  });
                  if (!r.data)
                    throw new Error(
                      "Unable to create a resume. Refresh the comparison.",
                    );
                  router.push("/editor/#" + r.data.id);
                })
              }
            >
              Create editable resume
            </button>
          )}
          {result && (
            <MatchReport {...result} onAnswer={follow} disabled={pending} />
          )}
        </>
      )}
    </main>
  );
}
