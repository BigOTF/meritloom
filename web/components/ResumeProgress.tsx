import { FileText } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

export default function ResumeProgress({
  label,
  hint,
}: {
  label: string;
  hint: string;
}) {
  const reduced = useReducedMotion();
  return (
    <div role="status" aria-atomic="true" className="resumeProgress">
      <FileText aria-hidden size={23} />
      <div>
        <strong>{label}</strong>
        <small>{hint}</small>
      </div>
      <motion.span
        aria-hidden
        initial={false}
        animate={reduced ? { x: "100%" } : { x: ["-100%", "300%"] }}
        transition={
          reduced
            ? { duration: 0 }
            : { repeat: Infinity, duration: 1.6, ease: "easeInOut" }
        }
      />
    </div>
  );
}
