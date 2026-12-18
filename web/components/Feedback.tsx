export function Feedback({ busy, error }: { busy: boolean; error: string }) {
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  return busy ? (
    <p role="status" className="skeleton">
      Working…
    </p>
  ) : null;
}
