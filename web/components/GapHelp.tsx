"use client";
import { useState, useRef, useId } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  ChevronDown,
  Search,
  ArrowUpRight,
  BriefcaseBusiness,
  Layers,
  CodeXml,
  Award,
} from "lucide-react";
import { api } from "../lib/api";
import type { components } from "../lib/schema";
type S = components["schemas"];
const transition = { duration: 0.18 };
export function Definition({ term }: { term: string }) {
  const [open, toggle] = useState(false);
  const [data, set] = useState<S["Explanation"]>();
  const [loading, wait] = useState(false);
  const [failed, fail] = useState(false);
  const id = useId();
  async function load() {
    if (data || loading) return;
    wait(true);
    fail(false);
    try {
      const result = await api.POST("/api/documents/explain", {
        body: { term },
      });
      if (result.data) set(result.data);
      else fail(true);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="termHelp">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          toggle(!open);
          if (!open) void load();
        }}
      >
        <BookOpen size={16} />
        What does {term} mean?
        <motion.span animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown size={16} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={transition}
          >
            <div className="meaning" aria-live="polite">
              {failed ? (
                <button type="button" onClick={() => void load()}>
                  Couldn’t load the definition. Retry
                </button>
              ) : data ? (
                <>
                  <p>{data.meaning}</p>
                  {data.source && (
                    <a
                      href={data.source}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Tavily search result <ArrowUpRight size={14} />
                    </a>
                  )}
                </>
              ) : (
                "Looking up " + term + "…"
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
const kinds = {
  employment: ["Work", BriefcaseBusiness],
  project: ["Project", Layers],
  skill: ["Skill", CodeXml],
  achievement: ["Achievement", Award],
} as const;
export function EntryPicker({
  entries,
  value,
  select,
}: {
  entries: S["Fact"][];
  value: string;
  select: (id: string) => void;
}) {
  const [open, toggle] = useState(false);
  const [query, write] = useState("");
  const [index, focus] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = entries.find((f) => f.id === value);
  const rows = entries.filter((f) =>
    [f.title, f.organization, f.start, f.section]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function close() {
    toggle(false);
    trigger.current?.focus();
  }
  function choose(f: S["Fact"]) {
    select(f.id);
    close();
  }
  function move(i: number) {
    focus(i);
    document.getElementById(id + "-" + i)?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div
      className="entryPicker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      <span id={id + "-label"}>Which role or project shows this?</span>
      <button
        ref={trigger}
        className="entryTrigger"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={id + "-label " + id + "-selection"}
        onClick={() => {
          toggle(!open);
          focus(0);
          write("");
        }}
      >
        <Layers size={18} />
        <span id={id + "-selection"}>
          {selected
            ? [selected.title, selected.organization]
                .filter(Boolean)
                .join(" · ")
            : "Choose a resume entry"}
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="entryPanel"
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={transition}
          >
            <div className="entrySearch">
              <Search size={17} />
              <input
                autoFocus
                role="combobox"
                aria-label="Search resume entries"
                aria-controls={id}
                aria-expanded={open}
                aria-activedescendant={
                  rows.length ? id + "-" + index : undefined
                }
                placeholder="Search by role, company or skill"
                value={query}
                onChange={(e) => {
                  write(e.target.value);
                  focus(0);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (rows[index]) choose(rows[index]);
                  }
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    if (rows.length)
                      move(
                        (index +
                          (e.key === "ArrowDown" ? 1 : -1) +
                          rows.length) %
                          rows.length,
                      );
                  }
                }}
              />
            </div>
            <div role="listbox" aria-label="Resume entries" id={id}>
              {rows.map((f, i) => {
                const [kind, Icon] = kinds[f.section as keyof typeof kinds];
                return (
                  <div
                    key={f.id}
                    role="option"
                    id={id + "-" + i}
                    aria-selected={value === f.id}
                    data-active={index === i}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(f)}
                  >
                    <Icon size={18} />
                    <div>
                      <strong>{f.title}</strong>
                      <small>
                        {[kind, f.organization, f.start]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                    {value === f.id && <Check size={16} />}
                  </div>
                );
              })}
            </div>
            {!rows.length && (
              <p role="status">No entries found. Try a shorter search.</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
