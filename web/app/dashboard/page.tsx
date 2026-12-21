"use client";
import { useEffect } from "react";
import Link from "next/link";

export default function Dashboard() {
  useEffect(() => {
    const fragment = window.location.hash.slice(1);
    const tab = ["resume", "edit", "applications"].includes(fragment)
      ? fragment
      : "chat";
    window.location.replace("/dashboard/" + tab + "/");
  }, []);
  return (
    <main className="wrap">
      <p role="status">Opening your workspace…</p>
      <Link href="/dashboard/chat/">Open chat</Link>
    </main>
  );
}
