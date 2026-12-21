"use client";
import MotionChoice from "./MotionChoice";
import { useState } from "react";
import { motion, MotionConfig } from "framer-motion";
import { Sparkles, Minus, Plus, Check, ChevronDown } from "lucide-react";
import type { components } from "../lib/schema";
import { api } from "../lib/api";
type Options = components["schemas"]["SummaryOptions"];

function rewrite(
  data: Options,
  years: number,
  focus: string[],
  example: string,
) {
  const lines: string[] = [];
  const experience = years
    ? years +
      "+ " +
      (years === 1 ? "year" : "years") +
      " of professional experience overall"
    : "";
  if (data.role)
    lines.push(data.role + (experience ? " with " + experience : "") + ".");
  else if (experience) lines.push(experience + ".");
  if (focus.length)
    lines.push(
      "Skills include " + new Intl.ListFormat("en").format(focus) + ".",
    );
  if (example) lines.push(example);
  return lines.join(" ");
}

export default function SummaryStudio({
  doc,
  original,
  apply,
  locked,
}: {
  doc: components["schemas"]["Document"];
  original: string;
  apply: (value: string) => void;
  locked: boolean;
}) {
  const [data, set] = useState<Options>();
  const [loading, wait] = useState(false);
  const [error, fail] = useState("");
  const [years, count] = useState(0);
  const [skills, pick] = useState<string[]>([]);
  const [example, highlight] = useState("");
  const [edit, write] = useState<string>();
  const [open, toggle] = useState(false);
  async function start() {
    toggle(true);
    wait(true);
    fail("");
    set(undefined);
    write(undefined);
    try {
      const response = await api.GET("/api/documents/{doc}/summary", {
        params: { path: { doc: doc.id } },
      });
      const options = response.data;
      if (!options || options.version !== doc.version) {
        fail("Couldn’t load the saved version. Close and try again.");
        return;
      }
      set(options);
      pick(options.skills.slice(0, 4));
      highlight(options.highlights[0] ?? "");
      const requested = parseInt(options.requirement);
      count(
        requested > 0
          ? Math.min(requested, options.supported_years)
          : options.supported_years,
      );
    } catch {
      fail("Connection lost. Close and try again.");
    } finally {
      wait(false);
    }
  }
  const generated = data ? rewrite(data, years, skills, example) : "";
  const value = edit ?? (generated || original);
  const exceeds =
    data &&
    Array.from(value.matchAll(/\b(\d+)\+?\s*(?:years?|yrs?)\b/gi)).some(
      (m) => Number(m[1]) > data.supported_years,
    );
  const stale = data && data.version !== doc.version;
  return (
    <MotionConfig reducedMotion="user">
      <section className="summaryStudio">
        <button
          className="studioTrigger"
          aria-expanded={open}
          disabled={loading || (!open && locked)}
          onClick={() => (open ? toggle(false) : void start())}
        >
          <Sparkles size={18} />
          Rewrite summary
          <ChevronDown size={17} />
        </button>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className="studioContent"
          >
            {loading && <p role="status">Finding relevant experience…</p>}
            {error && <p role="alert">{error}</p>}
            {data && (
              <>
                <strong>{data.target || doc.name}</strong>
                <details>
                  <summary>Current summary</summary>
                  <p>{original}</p>
                </details>
                <fieldset disabled={edit !== undefined || locked || !!stale}>
                  <legend>Years to highlight</legend>
                  <div className="yearControls">
                    <button
                      aria-label="Decrease years"
                      disabled={!years}
                      onClick={() => count(years - 1)}
                    >
                      <Minus size={16} />
                    </button>
                    <output>
                      {years
                        ? years + "+ " + (years === 1 ? "year" : "years")
                        : "Omit years"}
                    </output>
                    <button
                      aria-label="Increase years"
                      disabled={years >= data.supported_years}
                      onClick={() => count(years + 1)}
                    >
                      <Plus size={16} />
                    </button>
                    <button onClick={() => count(0)}>Omit</button>
                  </div>
                  <p>
                    {data.requirement &&
                      "Posting mentions " + data.requirement + ". "}
                    {data.supported_years
                      ? "Up to " +
                        data.supported_years +
                        " full years based on your " +
                        data.basis +
                        "."
                      : "No verified year count. Check your dates in My resume."}{" "}
                    This is total experience across roles.
                  </p>
                  {!!data.skills.length && (
                    <>
                      <strong>Skills to emphasize</strong>
                      <div className="focusTerms">
                        {data.skills.map((term) => (
                          <button
                            key={term}
                            aria-pressed={skills.includes(term)}
                            onClick={() =>
                              pick(
                                skills.includes(term)
                                  ? skills.filter((t) => t !== term)
                                  : [...skills, term],
                              )
                            }
                          >
                            {skills.includes(term) && <Check size={14} />}
                            {term}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {!!data.highlights.length && (
                    <div>
                      Work example
                      <MotionChoice
                        label="Work example"
                        value={example}
                        disabled={edit !== undefined || locked || !!stale}
                        onChange={highlight}
                        options={[
                          { value: "", label: "No example" },
                          ...data.highlights.map((line) => ({
                            value: line,
                            label: line,
                          })),
                        ]}
                      />
                    </div>
                  )}
                </fieldset>
                <label>
                  Proposed summary
                  <textarea
                    maxLength={3000}
                    rows={5}
                    value={value}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                {edit !== undefined && (
                  <button onClick={() => write(undefined)}>
                    Reset wording to use the controls
                  </button>
                )}
                {exceeds && (
                  <p role="alert">
                    This number exceeds the supported years. Check the original
                    dates before increasing it.
                  </p>
                )}
                {stale && (
                  <p role="alert">
                    This version changed. Reopen the summary to refresh.
                  </p>
                )}
                <div className="studioActions">
                  <button
                    className="primary"
                    disabled={
                      locked ||
                      !!stale ||
                      !!exceeds ||
                      !value.trim() ||
                      original === value.trim()
                    }
                    onClick={() => {
                      apply(value.trim());
                      toggle(false);
                    }}
                  >
                    Apply summary
                  </button>
                  <button onClick={() => toggle(false)}>Cancel</button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </section>
    </MotionConfig>
  );
}
