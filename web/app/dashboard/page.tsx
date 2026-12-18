"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "../../components/Landing";
import ProfileEditor from "../../components/ProfileEditor";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import { CircleUserRound, Files, BriefcaseBusiness } from "lucide-react";

export default function Dashboard() {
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
    return () => controller.abort();
  }, []);
  return (
    <main className="wrap">
      <header className="bar deskBar">
        <Brand />
        <nav aria-label="Workspace">
          {profile !== undefined && (
            <>
              <Link href="/jobs/">
                <BriefcaseBusiness size={17} /> Match a job
              </Link>
              <Link href="/editor/">
                <Files size={17} /> My resumes
              </Link>
            </>
          )}
          <Link href="/account/" className="action">
            <CircleUserRound size={18} /> Account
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
        <div role="status" className="skeleton">
          Loading your profile…
        </div>
      ) : (
        <ProfileEditor initial={profile} />
      )}
    </main>
  );
}
