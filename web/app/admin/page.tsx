"use client";
import { useEffect, useState } from "react";
import type { components } from "../../lib/schema";
import { api } from "../../lib/api";

export default function Admin() {
  const [data, setData] = useState<components["schemas"]["Metrics"]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api
      .GET("/api/admin/metrics", { signal: controller.signal })
      .then(({ data }) => {
        if (data) setData(data);
        else setError(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);
  if (!data)
    return (
      <main className="wrap" role="status">
        {error
          ? "Dashboard unavailable. Sign in with a verified administrator account."
          : "Checking access…"}
      </main>
    );
  return (
    <main className="wrap grid gap-6 py-12">
      <header>
        <p className="kicker">Meritloom / Administration</p>
        <h1>Service overview</h1>
        <p>
          Last {data.requests} API responses on this instance · {data.errors}{" "}
          errors · {data.mean_ms ?? "—"} ms average
        </p>
        <p>API and database · {data.health}</p>
      </header>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {(
          [
            "registrations",
            "active",
            "uploads",
            "generations",
            "exports",
          ] as const
        ).map((k) => (
          <div className="panel" key={k}>
            <dt className="capitalize">{k}</dt>
            <dd className="text-3xl">{data[k].toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <p>
        Active accounts have an unexpired session. Totals cover retained
        accounts.
      </p>
      <section className="panel">
        <h2>AI requests</h2>
        <p>
          Mean provider latency and reported tokens across all attempts. Missing
          measurements appear as —.
        </p>
        {data.providers.map((p) => (
          <article
            key={JSON.stringify([p.provider, p.model])}
            className="border-t py-4 break-words"
          >
            <h3>
              {p.provider} · {p.model}
            </h3>
            <p>
              {p.attempts} attempts · {p.failed} failed · {p.tokens ?? "—"}{" "}
              tokens · {p.latency_ms ?? "—"} ms
            </p>
          </article>
        ))}
        {!data.providers.length && <p>No model requests yet.</p>}
      </section>
      <section className="panel">
        <h2>Activity · last 30 days</h2>
        {data.daily.map((d) => (
          <p key={d.day} className="border-t py-3">
            <strong>{d.day} UTC</strong> · {d.uploads} uploads · {d.generations}{" "}
            generations · {d.exports} exports
          </p>
        ))}
        {!data.daily.length && <p>No document activity yet.</p>}
      </section>
      <section className="panel">
        <h2>Release evaluations</h2>
        {data.evaluations.length ? (
          data.evaluations.map((e) => <p key={e}>{e}</p>)
        ) : (
          <p>No published runs yet.</p>
        )}
      </section>
    </main>
  );
}
