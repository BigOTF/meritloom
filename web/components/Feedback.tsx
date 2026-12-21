import { motion, useReducedMotion } from "framer-motion";
import { LoaderCircle } from "lucide-react";

export function Feedback({
  busy,
  error,
  label,
}: {
  busy: boolean;
  error: string;
  label: string;
}) {
  const reduced = useReducedMotion();
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!busy) return null;
  return (
    <motion.div
      className="taskProgress"
      role="status"
      initial={reduced ? false : { opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.16, duration: 0.16 }}
    >
      <span aria-hidden="true">
        <LoaderCircle size={18} className="motion-safe:animate-spin" />
      </span>
      {label}
    </motion.div>
  );
}
