"use client";

import { useEffect, useState } from "react";

function toShown(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export function RuDateField({
  label,
  helper,
  value,
  onChange,
}: {
  label: string;
  helper?: string;
  value: string;
  onChange: (iso: string) => void;
}) {
  const [text, setText] = useState(toShown(value));
  useEffect(() => {
    setText(toShown(value));
  }, [value]);
  return (
    <label className="flex flex-col gap-1">
      <span>{label}</span>
      <input
        className="field"
        inputMode="numeric"
        placeholder="дд.мм.гггг"
        value={text}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
          const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
          setText(parts.join("."));
          if (digits.length === 8) onChange(`${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`);
          else onChange("");
        }}
      />
      {helper ? <span className="muted text-xs">{helper}</span> : null}
    </label>
  );
}
