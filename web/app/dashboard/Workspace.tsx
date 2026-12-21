"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "../../components/Landing";
import ProfileEditor from "../../components/ProfileEditor";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import {
  CircleUserRound,
  Files,
  MessagesSquare,
  FileUser,
  Upload,
  BriefcaseBusiness,
} from "lucide-react";
import CareerChat from "../../components/CareerChat";
import "../editor/editor.css";
import "./chat.css";

export default function Workspace({
  mode,
}: {
  mode: "chat" | "edit" | "resume" | "applications";
}) {
  const [session, newSession] = useState(0);
  const [profile, setProfile] = useState<
    components["schemas"]["Profile"] | null
  >();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api
      .GET("/api/profile", { signal: controller.signal })
      .then((r) => {
        if (!r.response.ok)
          setError(
            r.response.status === 401
              ? "Sign in to open your career profile."
              : "We couldn’t load your profile. Try again.",
          );
        else setProfile(r.data ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Connection lost. Refresh to try again.");
      });
    return () => {
      controller.abort();
    };
  }, []);
  return (
    <main className="wrap workspaceShell">
      <header className="bar deskBar">
        <Brand />
        <nav aria-label="Workspace">
          {profile !== undefined && (
            <>
              <Link
                aria-current={
                  ["edit", "resume", "applications"].includes(mode)
                    ? undefined
                    : "page"
                }
                href="/dashboard/chat/"
                onNavigate={(event) => {
                  if (mode === "chat") {
                    event.preventDefault();
                    newSession((n) => n + 1);
                  }
                }}
              >
                <MessagesSquare size={16} /> New chat
              </Link>
              <Link
                href="/dashboard/resume/"
                aria-current={
                  ["resume", "edit"].includes(mode) ? "page" : undefined
                }
              >
                <FileUser size={16} /> My resume
              </Link>
              <Link href="/editor/">
                <Files size={16} /> Tailored resumes
              </Link>
              <Link
                href="/dashboard/applications/"
                aria-current={mode === "applications" ? "page" : undefined}
              >
                <BriefcaseBusiness size={16} /> Applications
              </Link>
            </>
          )}
          <Link href="/account/" className="action">
            <CircleUserRound size={18} /> Settings
          </Link>
        </nav>
      </header>
      {error ? (
        <section className="panel">
          <h1>Career profile</h1>
          <p role="alert">{error}</p>
          <Link href="/account/" className="action primary">
            Sign in
          </Link>
        </section>
      ) : profile === undefined ? (
        <div role="status" className="profileLoader">
          <span className="sr-only">Loading your workspace…</span>
          <div aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
      ) : mode === "edit" || mode === "resume" ? (
        <>
          <div className="resumeSwitch">
            <Link href="/import/">
              <Upload size={16} /> Upload a new resume
            </Link>
          </div>
          <ProfileEditor
            key={mode}
            initial={profile}
            startReview={mode === "resume" && !!profile}
            onSaved={setProfile}
          />
        </>
      ) : (
        <CareerChat
          key={mode + session}
          profile={profile}
          applications={mode === "applications"}
        />
      )}
    </main>
  );
}
