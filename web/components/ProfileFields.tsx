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

export function SkillField({ value, onChange }: Field) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const parts = value.split(",");
  const editing = active ?? parts.length;
  const draft = parts[editing]?.trimStart() ?? "";
  function remove(index: number) {
    onChange(
      parts
        .filter((_, i) => i !== index)
        .join(",")
        .trimStart(),
    );
    setActive(null);
    input.current?.focus();
  }
  function change(text: string) {
    const next = [...parts];
    if (editing === parts.length && !value.trim()) next.length = 0;
    const index = Math.min(editing, next.length);
    next[index] = text;
    const joined = next.map((p) => p.trimStart()).join(", ");
    if (joined.length > 180) return;
    onChange(joined);
    setActive(index + text.split(",").length - 1);
  }
  return (
    <div className="skillsField">
      <label htmlFor={id}>Skills</label>
      <div
        className="tokenBox"
        onClick={(e) => {
          if (e.target === e.currentTarget) input.current?.focus();
        }}
      >
        {parts.map((part, i) =>
          part.trim() && i !== editing ? (
            <span key={i}>
              <button
                type="button"
                aria-label={"Edit " + part.trim()}
                onClick={() => {
                  setActive(i);
                  input.current?.focus();
                }}
              >
                {part.trim()}
              </button>
              <button
                type="button"
                aria-label={"Remove " + part.trim()}
                onClick={() => remove(i)}
              >
                <X size={14} />
              </button>
            </span>
          ) : null,
        )}
        <input
          id={id}
          ref={input}
          aria-describedby={id + "-help"}
          value={draft}
          placeholder="Add a skill"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              input.current?.blur();
              input.current?.focus();
            }
          }}
          onBlur={() => {
            if (active !== null) {
              const clean = parts
                .map((p) => p.trim())
                .filter(Boolean)
                .join(", ");
              if (clean !== value) onChange(clean);
              setActive(null);
            }
          }}
        />
      </div>
      <small id={id + "-help"}>
        Press Enter or type a comma to add a skill. Select a chip to edit it. ·{" "}
        {value.length}/180
      </small>
    </div>
  );
}
