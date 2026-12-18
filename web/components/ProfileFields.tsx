import { useRef, useState, useId } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

type Field = { value: string; onChange: (value: string) => void };
export const datePattern = "[12][0-9]{3}(-0[1-9]|-1[0-2])?";
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export function DateField({
  label,
  value,
  onChange,
  disabled = false,
}: Field & { label: string; disabled?: boolean }) {
  const id = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const [year, setYear] = useState(new Date().getFullYear());
  function pick(date: string) {
    onChange(date);
    modal.current?.close();
  }
  return (
    <div className="dateField">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id}
          disabled={disabled}
          pattern={datePattern}
          placeholder="Year or year-month"
          title="Enter a year (2022) or year and month (2022-03)"
          maxLength={7}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-label={"Choose " + label.toLowerCase()}
          onClick={() => {
            setYear(
              /^[12]\d{3}/.test(value)
                ? Number(value.slice(0, 4))
                : new Date().getFullYear(),
            );
            modal.current?.showModal();
          }}
        >
          <CalendarDays size={19} />
        </button>
      </div>
      <dialog
        ref={modal}
        className="monthPicker"
        aria-label={label}
        onClick={(event) => {
          if (event.target === event.currentTarget) modal.current?.close();
        }}
      >
        <div>
          <header>
            <strong>{label}</strong>
            <button
              type="button"
              aria-label="Close calendar"
              onClick={() => modal.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <div className="yearBar">
            <button
              type="button"
              aria-label="Previous year"
              disabled={year <= 1000}
              onClick={() => setYear(year - 1)}
            >
              <ChevronLeft />
            </button>
            <strong aria-live="polite">{year}</strong>
            <button
              type="button"
              aria-label="Next year"
              disabled={year >= 2999}
              onClick={() => setYear(year + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="months">
            {months.map((name, i) => {
              const date = year + "-" + String(i + 1).padStart(2, "0");
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={date === value}
                  onClick={() => pick(date)}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <footer>
            <button type="button" onClick={() => pick("")}>
              Clear
            </button>
            <button type="button" onClick={() => pick(String(year))}>
              Use {year} only
            </button>
          </footer>
        </div>
      </dialog>
    </div>
  );
}

export function splitTags(value: string) {
  const tags: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < value.length; i++) {
    if ("([{".includes(value[i])) depth++;
    if (")]}".includes(value[i])) depth = Math.max(0, depth - 1);
    if (!depth && ",;\n".includes(value[i])) {
      tags.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  tags.push(value.slice(start).trim());
  return tags;
}

type Group = { id: string; value: string };
export function SkillField({
  items,
  onChange,
  stack = false,
}: {
  items: Group[];
  onChange: (id: string | null, value: string) => void;
  stack?: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [active, edit] = useState<{ group: string; index: number }>();
  const [draft, write] = useState("");
  const [error, fail] = useState("");
  const groups = items.map((item) => {
    const prefix = stack
      ? ""
      : (item.value.match(/^[^,:()\n]{1,50}:\s*/)?.[0] ?? "");
    return {
      ...item,
      prefix,
      tags: splitTags(item.value.slice(prefix.length)).filter(Boolean),
    };
  });
  function commit(group?: string, index?: number, raw = draft) {
    const row =
      groups.find((g) => g.id === group) ?? (stack ? groups[0] : undefined);
    const parts = splitTags(raw).filter(Boolean);
    const tags = row ? [...row.tags] : [];
    tags.splice(index ?? tags.length, index === undefined ? 0 : 1, ...parts);
    const value = tags.length ? (row?.prefix ?? "") + tags.join(", ") : "";
    const max = stack ? 500 : row && row.value.length > 180 ? 3000 : 180;
    if (value.length > max) {
      const message = "Keep this group within " + max + " characters.";
      fail(message);
      input.current?.setCustomValidity(message);
      return;
    }
    if (stack && modal.current?.open && !parts.length) {
      fail("Enter at least one technology.");
      return;
    }
    modal.current?.close();
    if (row || value) onChange(row?.id ?? null, value);
    write("");
    edit(undefined);
    fail("");
    input.current?.setCustomValidity("");
  }
  function finish() {
    if (active || draft.trim()) commit(active?.group, active?.index);
  }
  return (
    <div className="skillsField">
      <label htmlFor={id} className={stack ? "" : "sr-only"}>
        {stack ? "Technology stack" : "Skills"}
      </label>
      <div
        className="tokenBox"
        onClick={(e) => {
          if (!stack && e.target === e.currentTarget) input.current?.focus();
        }}
      >
        {groups.flatMap((row) =>
          row.tags.map((tag, index) => (
            <span
              key={row.id + "-" + index}
              data-selected={active?.group === row.id && active.index === index}
            >
              <button
                type="button"
                aria-label={"Edit " + tag}
                onClick={() => {
                  edit({ group: row.id, index });
                  write(tag);
                  if (stack) modal.current?.showModal();
                  input.current?.focus();
                }}
              >
                {tag}
              </button>
              <button
                type="button"
                aria-label={"Remove " + tag}
                onClick={() => {
                  commit(row.id, index, "");
                  input.current?.focus();
                }}
              >
                <X size={14} />
              </button>
            </span>
          )),
        )}
        {stack ? (
          <>
            <button
              className="stackAdd"
              type="button"
              onClick={() => modal.current?.showModal()}
            >
              ＋ Add technology
            </button>
            <dialog
              className="stackModal"
              ref={modal}
              aria-labelledby={id + "-heading"}
              onClick={(e) => {
                if (e.target === e.currentTarget) modal.current?.close();
              }}
              onClose={() => {
                edit(undefined);
                write("");
                fail("");
                input.current?.setCustomValidity("");
              }}
            >
              <div>
                <h3 id={id + "-heading"}>
                  {active ? "Edit technology" : "Add technology"}
                </h3>
                <label htmlFor={id}>Technology stack</label>
                <input
                  id={id}
                  ref={input}
                  autoFocus
                  placeholder="React, TypeScript, PostgreSQL"
                  value={draft}
                  onChange={(e) => {
                    write(e.target.value);
                    fail("");
                    e.target.setCustomValidity("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commit(active?.group, active?.index);
                    }
                  }}
                />
                <small>Separate technologies with commas.</small>
                {error && <p role="alert">{error}</p>}
                <footer>
                  <button type="button" onClick={() => modal.current?.close()}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!draft.trim()}
                    onClick={() => commit(active?.group, active?.index)}
                  >
                    {active ? "Save changes" : "Add to stack"}
                  </button>
                </footer>
              </div>
            </dialog>
          </>
        ) : (
          <input
            ref={input}
            id={id}
            value={draft}
            placeholder={stack ? "Add technology" : "Add a skill"}
            aria-describedby={id + "-hint"}
            onChange={(e) => {
              const text = e.target.value;
              fail("");
              e.target.setCustomValidity("");
              write(text);
              if (text.endsWith(",") && splitTags(text).at(-1) === "")
                commit(active?.group, active?.index, text);
            }}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                finish();
              }
              if (e.key === "Escape") {
                edit(undefined);
                write("");
                fail("");
                e.currentTarget.setCustomValidity("");
              }
            }}
          />
        )}
      </div>
      {!stack && error && <p role="alert">{error}</p>}
      {!stack && (
        <small id={id + "-hint"}>Enter or comma to add · Select to edit</small>
      )}
    </div>
  );
}
