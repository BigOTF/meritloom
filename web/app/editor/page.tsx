"use client";
import { useEffect, useState } from "react";
import { Feedback } from "../../components/Feedback";
import Link from "next/link";
import { Brand } from "../../components/Landing";
import ResumeEditor from "../../components/ResumeEditor";
import { api } from "../../lib/api";
import type { components } from "../../lib/schema";
import "./editor.css";
type S = components["schemas"];
export default function Page() {
  const [doc, setDoc] = useState<S["Document"]>();
  const [list, setList] = useState<S["Summary"][]>();
  const [error, fail] = useState("");
  useEffect(() => {
    async function load() {
      const id = location.hash.slice(1);
      if (id) {
        const r = await api.GET("/api/documents/{doc}", {
          params: { path: { doc: id } },
        });
        if (!r.data) throw new Error();
        setDoc(r.data);
      } else {
        const r = await api.GET("/api/documents");
        if (!r.data) throw new Error();
        setList(r.data);
      }
    }
    load().catch(() => fail("Unable to open resumes. Sign in and try again."));
  }, []);
  async function remove(item: S["Summary"]) {
    if (!confirm("Delete this resume and its entire history?")) return;
    try {
      const r = await api.DELETE("/api/documents/{doc}", {
        params: { path: { doc: item.id }, query: { version: item.version } },
      });
      if (!r.response.ok) throw new Error();
      setList((items) => items?.filter((i) => i.id !== item.id));
    } catch {
      fail("Could not delete. Refresh to check for changes.");
    }
  }
  return (
    <main className="wrap editor">
      <header className="bar">
        <Brand />
        <Link className="action" href="/dashboard/chat/">
          New chat
        </Link>
      </header>
      {error && (
        <p role="alert">
          {error} <Link href="/account/">Account</Link>
        </p>
      )}
      {doc ? (
        <ResumeEditor initial={doc} />
      ) : list ? (
        <section className="panel">
          <h1>My resumes</h1>
          <Link href="/dashboard/chat/" className="action primary">
            Match a new job
          </Link>
          {!list.length && (
            <p>Create a resume from a job comparison to see it here.</p>
          )}
          {list.map((item) => (
            <article key={item.id} className="rowTools">
              <button
                onClick={() => {
                  history.replaceState(null, "", "#" + item.id);
                  location.reload();
                }}
              >
                {item.name} · v{item.version}
              </button>
              <button onClick={() => remove(item)}>Delete</button>
            </article>
          ))}
        </section>
      ) : (
        !error && (
          <Feedback busy error="" label="Opening your resume workspace…" />
        )
      )}
    </main>
  );
}
