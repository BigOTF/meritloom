import { useState, useRef, useEffect } from "react";
import { api } from "../lib/api";
import type { components } from "../lib/schema";

type Document = components["schemas"]["Document"];
type Body = Document["body"];
export function useDraft(initial: Document) {
  const [doc, setDoc] = useState(initial);
  const [body, setBody] = useState(initial.body);
  const [past, back] = useState<Body[]>([]);
  const [future, forward] = useState<Body[]>([]);
  const [busy, wait] = useState(false);
  const [issue, fail] = useState("");
  const retry = useRef<components["schemas"]["Edit"] | null>(null);
  const [immediate, flush] = useState(false);
  const dirty = body !== doc.body;
  const path = { doc: doc.id };
  function edit(next: Body) {
    back((p) => [...p.slice(-49), body]);
    forward([]);
    setBody(next);
  }
  function undo() {
    const last = past.at(-1);
    if (last) {
      forward([body, ...future]);
      back(past.slice(0, -1));
      setBody(last);
    }
  }
  function redo() {
    if (future.length) {
      back([...past, body]);
      setBody(future[0]);
      forward(future.slice(1));
    }
  }
  useEffect(() => {
    if (!dirty && !busy && !issue) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy, issue]);
  useEffect(() => {
    if (busy || issue || (!dirty && !retry.current)) return;
    const timer = setTimeout(
      async () => {
        const payload = retry.current ?? {
          version: doc.version,
          body,
          request_id: crypto.randomUUID(),
        };
        retry.current = payload;
        wait(true);
        try {
          const r = await api.PUT("/api/documents/{doc}", {
            params: { path: { doc: doc.id } },
            body: payload,
          });
          if (!r.data) {
            if (r.response.status === 409) fail("conflict");
            else {
              retry.current = null;
              fail("Check your fields and try saving again.");
            }
            return;
          }
          retry.current = null;
          setDoc(r.data);
          const saved = r.data.body;
          setBody((current) => (current === payload.body ? saved : current));
        } catch {
          fail("Connection lost. Your edits are still here.");
        } finally {
          flush(false);
          wait(false);
        }
      },
      immediate ? 0 : 750,
    );
    return () => clearTimeout(timer);
  }, [body, busy, dirty, doc, issue, immediate]);
  async function reload(keep: boolean) {
    wait(true);
    try {
      const r = await api.GET("/api/documents/{doc}", { params: { path } });
      if (!r.data) throw new Error();
      retry.current = null;
      setDoc(r.data);
      fail("");
      if (!keep) {
        setBody(r.data.body);
        back([]);
        forward([]);
      }
    } catch {
      fail("conflict");
    } finally {
      wait(false);
    }
  }
  async function restore(target: number) {
    wait(true);
    try {
      const r = await api.POST("/api/documents/{doc}/restore", {
        params: { path },
        body: { version: doc.version, target, request_id: crypto.randomUUID() },
      });
      if (!r.data) throw new Error();
      edit(r.data.body);
      setDoc(r.data);
    } catch {
      fail("conflict");
    } finally {
      wait(false);
    }
  }
  return {
    doc,
    body,
    edit,
    undo,
    redo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    issue,
    busy,
    dirty,
    reload,
    restore,
    saveNow: () => flush(true),
    retry: () => fail(""),
  };
}
