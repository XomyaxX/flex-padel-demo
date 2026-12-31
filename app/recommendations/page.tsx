"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

type Row = {
  id: string;
  clientName: string;
  typeLabel: string;
  reason: string;
  score: number;
  channel: string;
  status: string;
  preview: string;
};

export default function RecommendationsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [draftReason, setDraftReason] = useState("");

  const load = useCallback(() => api<{ rows: Row[] }>("/api/recommendations").then((data) => setRows(data.rows)), []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const decide = useCallback(async (status: string, ids?: string[]) => {
    const target = ids ?? (rows[active] ? [rows[active].id] : []);
    if (!target.length) return;
    setError("");
    try {
      await api("/api/recommendations", { method: "PATCH", body: JSON.stringify({ ids: target, status, reason: ids ? undefined : draftReason }) });
      setPicked([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не получилось");
    }
  }, [active, draftReason, load, rows]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (event.key === "j") setActive((value) => Math.min(rows.length - 1, value + 1));
      if (event.key === "k") setActive((value) => Math.max(0, value - 1));
      if (event.key === "a") decide("approved").catch(() => undefined);
      if (event.key === "d") decide("declined").catch(() => undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, rows.length]);

  const current = rows[active];
  useEffect(() => {
    setDraftReason(current?.reason ?? "");
  }, [current?.id, current?.reason]);

  return (
    <div className="p-4 flex flex-col gap-4 page-in">
      <Hint id="recs" text="Очередь рекомендаций: A подтверждает, D отклоняет, J и K листают карточки. Рекламные типы уходят только при согласии клиента и вне тихих часов." />
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <div className="display text-3xl">Очередь рекомендаций</div>
          <div className="muted">Клавиши: J / K, A подтвердить, D отклонить</div>
        </div>
        <div className="flex gap-2">
          <Link className="btn btn-ghost" href="/recommendations/rules">Правила</Link>
          <Link className="btn btn-ghost" href="/recommendations/journal">Журнал</Link>
          <button className="btn btn-accent" onClick={() => decide("approved", picked)}>Подтвердить выбранные</button>
          <button className="btn btn-ghost" onClick={() => decide("declined", picked)}>Отклонить выбранные</button>
        </div>
      </div>
      {error ? <div className="card p-3">{error}</div> : null}
      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-4">
        <div className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <button
              key={row.id}
              className={`card p-3 text-left ${index === active ? "outline outline-2 outline-[var(--accent)]" : ""}`}
              onClick={() => setActive(index)}
              onContextMenu={(event) => {
                event.preventDefault();
                setPicked((prev) => (prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id]));
              }}
            >
              <div className="flex justify-between gap-2">
                <strong>{row.clientName}</strong>
                <span className="muted">{row.status}</span>
              </div>
              <div>{row.typeLabel} · {row.score}</div>
              <div className="text-sm mt-1">{row.reason}</div>
              <label className="text-sm flex gap-2 mt-2">
                <input
                  type="checkbox"
                  checked={picked.includes(row.id)}
                  onChange={() => setPicked((prev) => (prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id]))}
                />
                В пакет
              </label>
            </button>
          ))}
        </div>
        <div className="card p-4 flex flex-col gap-3">
          <div className="display text-xl">Симулятор</div>
          <div className="muted text-sm">Так сообщение увидит клиент. Доставка в приложение, Telegram и SMS пока учебная.</div>
          <div className="rounded-2xl bg-[var(--bg-2)] p-4 min-h-32">{current?.preview ?? "Выберите карточку"}</div>
          <label className="text-sm muted">Текст для клиента
            <textarea className="mt-1 w-full rounded-xl border border-[var(--line)] bg-transparent p-2" rows={3} value={draftReason} onChange={(event) => setDraftReason(event.target.value)} />
          </label>
          <button className="btn btn-accent" onClick={() => decide("approved")}>Подтвердить</button>
          <button className="btn btn-ghost" onClick={() => decide("declined")}>Отклонить</button>
        </div>
      </div>
    </div>
  );
}
