import { useState } from "react";
import type { components } from "../lib/schema";
type S = components["schemas"];
type Props = {
  context: S["Context"];
  comparison: S["Comparison"];
  onAnswer: (index: number, answer: string) => void;
  disabled: boolean;
};
function count(signal?: S["Signal"]) {
  return signal?.total ? signal.hits + " / " + signal.total : "Unavailable";
}
function percent(value: number | null) {
  return value === null ? "Unavailable" : Math.round(value * 100) + "%";
}
function jump(id: string) {
  document.getElementById("original-" + id)?.focus();
}

export default function MatchReport({
  context,
  comparison: c,
  onAnswer,
  disabled,
}: Props) {
  const [skipped, skip] = useState<number[]>([]);
  const [filter, setFilter] = useState(false);
  const { before, after } = c;
  const rows = before.matches.filter((m) => !filter || !m.evidence.length);
  return (
    <>
      <details className="posting">
        <summary>View saved job description</summary>
        <p>{context.job.description}</p>
      </details>
      <div className="jobColumns">
        <section className="panel">
          <h2>Match breakdown</h2>
          <p>
            Open any row to see the calculation. These checks cannot predict an
            employer’s decision.
          </p>
          <div className="measure labels">
            <span>{before.version}</span>
            <span>Before</span>
            <span>After</span>
          </div>
          {before.signals.map((s) => (
            <details key={s.name} className="metric">
              <summary className="measure">
                <span>{s.name}</span>
                <span>{count(s)}</span>
                <strong>
                  {count(after.signals.find((x) => x.name === s.name))}
                </strong>
              </summary>
              <p>{s.rule} A missing denominator is shown as unavailable.</p>
            </details>
          ))}
          <details className="metric">
            <summary className="measure">
              <span>Concept overlap</span>
              <span>{percent(before.similarity)}</span>
              <strong>{percent(after.similarity)}</strong>
            </summary>
            <p>
              Shared normalized terms divided by the square root of the product
              of both vocabulary sizes. This approximation can miss context.
            </p>
            {[before, after].map((r, i) => (
              <p key={i}>
                {i ? "After" : "Before"} · {r.shared.length} shared across{" "}
                {r.concept_counts.join(" × ")} terms. {r.shared.join(", ")}
              </p>
            ))}
          </details>
        </section>
        <section className="panel">
          <h2>Evidence</h2>
          <p>
            Missing evidence means we found no supporting phrase. It does not
            rule out experience.
          </p>
          <button aria-pressed={filter} onClick={() => setFilter(!filter)}>
            {filter ? "Show all" : "Show gaps only"}
          </button>
          {!rows.length && (
            <p>
              {filter
                ? "No gaps detected."
                : "No terms identified. Try a more detailed posting."}
            </p>
          )}
          {rows.map((m) => {
            const req = context.job.requirements[m.index];
            return (
              <details className="metric" key={m.index}>
                <summary>
                  <span>{req.term}</span>
                  <strong>{m.evidence.length ? "Linked" : "Check"}</strong>
                </summary>
                <p>
                  {req.kind} · “{req.excerpt}”
                </p>
                {m.evidence.map((id) => (
                  <button className="source" key={id} onClick={() => jump(id)}>
                    View source ·{" "}
                    {c.baseline.facts.find((f) => f.id === id)?.title}
                  </button>
                ))}
                {m.question &&
                  (skipped.includes(m.index) ? (
                    <button
                      onClick={() => skip(skipped.filter((i) => i !== m.index))}
                    >
                      Answer later
                    </button>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onAnswer(
                          m.index,
                          String(new FormData(e.currentTarget).get("answer")),
                        );
                      }}
                    >
                      <label>
                        {m.question}
                        <textarea
                          name="answer"
                          maxLength={1500}
                          required
                          rows={3}
                        />
                      </label>
                      <div className="jobTools">
                        <button className="primary" disabled={disabled}>
                          Review answer
                        </button>
                        <button
                          type="button"
                          onClick={() => skip([...skipped, m.index])}
                        >
                          Skip
                        </button>
                      </div>
                    </form>
                  ))}
              </details>
            );
          })}
        </section>
      </div>
      <h2>Resume comparison</h2>
      <p>
        Based on your approved profile. Suggested changes are temporary. Your
        saved profile stays unchanged.
      </p>
      <div className="jobColumns">
        {[c.baseline, c.proposed].map((doc, i) => (
          <section className="panel preview" key={i}>
            <p className="kicker">
              {i ? "Tailored proposal" : "Approved baseline"}
            </p>
            <h2>{doc.contact.name || "Contact details"}</h2>
            <p>
              {[
                doc.contact.email,
                doc.contact.phone,
                doc.contact.location,
                doc.contact.github,
                doc.contact.linkedin,
                doc.contact.website,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {doc.facts.map((f) => {
              const change = i
                ? c.changes.find((x) => x.fact_id === f.id)
                : undefined;
              return (
                <article
                  key={f.id}
                  tabIndex={-1}
                  id={(i ? "proposal-" : "original-") + f.id}
                  className={change ? "revised" : ""}
                >
                  <small>{f.section}</small>
                  <h3>{f.title}</h3>
                  {f.url && <p>{f.url}</p>}
                  <p>
                    {[
                      f.organization,
                      [f.start, f.end].filter(Boolean).join(" – "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {f.details && (
                    <p>
                      {f.stack && <span>{f.stack} · </span>}
                      {f.details}
                    </p>
                  )}
                  {change && (
                    <div>
                      <p>{change.reason}</p>
                      <button className="source" onClick={() => jump(f.id)}>
                        View original
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            <details>
              <summary>
                Writing checks ({(i ? after : before).notes.length})
              </summary>
              {(i ? after : before).notes.map((n, j) => (
                <div key={j}>
                  <p>{n.advice}</p>
                  {n.fact_id ? (
                    <button
                      className="source"
                      onClick={() =>
                        document
                          .getElementById(
                            (i ? "proposal-" : "original-") + n.fact_id,
                          )
                          ?.focus()
                      }
                    >
                      {n.evidence}
                    </button>
                  ) : (
                    <p>{n.evidence}</p>
                  )}
                </div>
              ))}
            </details>
          </section>
        ))}
      </div>
    </>
  );
}
