"use client";

import { useEffect, useState } from "react";

export function Hint({ id, text }: { id: string; text: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(localStorage.getItem(`fp-hint-${id}`) !== "1");
  }, [id]);
  if (!open) return null;
  return (
    <div className="card p-3 flex items-start gap-3">
      <div className="text-sm flex-1">{text}</div>
      <button
        className="btn btn-ghost hint-ok"
        onClick={() => {
          localStorage.setItem(`fp-hint-${id}`, "1");
          setOpen(false);
        }}
      >
        Понятно
      </button>
    </div>
  );
}
