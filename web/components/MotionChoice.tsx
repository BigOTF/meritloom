import { useId, useRef, useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Check } from "lucide-react";

export default function MotionChoice({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: { value: string; label: string; preview?: string; caption?: string }[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, toggle] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();
  const selected = options.find((o) => o.value === value);
  const visible = open && !disabled;
  useEffect(() => {
    if (!visible) return;
    const node = root.current;
    node?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    function outside(e: PointerEvent) {
      if (!node?.contains(e.target as Node)) toggle(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [visible]);
  function close() {
    toggle(false);
    trigger.current?.focus();
  }
  return (
    <div
      className={selected?.preview ? "motionChoice templateGallery" : "motionChoice"}
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && visible) {
          e.preventDefault();
          e.stopPropagation();
          close();
          return;
        }
        const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
        if (selected?.preview) keys.push("ArrowLeft", "ArrowRight");
        if (!keys.includes(e.key)) return;
        e.preventDefault();
        if (!visible) {
          toggle(true);
          return;
        }
        const buttons = Array.from(
          root.current!.querySelectorAll<HTMLButtonElement>('[role="option"]'),
        );
        const i = buttons.indexOf(e.target as HTMLButtonElement);
        const n = buttons.length;
        buttons[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : (i + (["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : -1) + n) % n
        ]?.focus();
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={label + ", " + (selected?.label ?? "")}
        aria-haspopup="listbox"
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        disabled={disabled}
        onClick={() => toggle(!open)}
      >
        <span>{selected?.preview && "Template · "}{selected?.label ?? label}</span>
        <ChevronDown size={16} />
      </button>
      {visible && (
        <motion.div
          id={id}
          role="listbox"
          aria-label={label}
          initial={reduced ? false : { opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          {options.map((o, i) => (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              role="option"
              aria-selected={value === o.value}
              onClick={() => {
                close();
                if (value !== o.value) onChange(o.value);
              }}
            >
              {o.preview && (
                <span aria-hidden="true" className="sampleSheet" style={{ backgroundImage: `url(${o.preview})` }} />
              )}
              {o.label}
              {o.caption && <small>{o.caption}</small>}
              {value === o.value && <Check size={16} />}
            </button>
          ))}
        </motion.div>
      )}
    </div>
  );
}
