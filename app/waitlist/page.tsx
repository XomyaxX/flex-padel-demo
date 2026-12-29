"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { RuDateField } from "@/components/RuDateField";
import { api } from "@/lib/api";

export default function WaitlistPage() {
  const [rows, setRows] = useState<{ id: number; last_name: string; first_name: string; court_id: string; start_at: string }[]>([]);
  const [message, setMessage] = useState("");
  const [date, setDate] = useState("2026-12-30");
  const load = () => api<{ rows: typeof rows }>("/api/waitlist").then((r) => setRows(r.rows));
  useEffect(() => {
    load().catch((e: Error) => setMessage(e.message));
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Серии и лист ожидания</div>
      <Hint id="waitlist" text="Еженедельная бронь ставит один и тот же час на несколько недель. Если слот занят, клиента можно поставить в лист ожидания: при отмене он получит предложение." />
      {message ? <div>{message}</div> : null}
      <div className="card p-4 flex flex-wrap gap-2 items-end">
        <RuDateField label="Первая дата" helper="Формат дд.мм.гггг." value={date} onChange={setDate} />
        <button
          className="btn btn-accent"
          onClick={async () => {
            const r = await api<{ created: string[]; skipped: string[] }>("/api/series", {
              method: "POST",
              body: JSON.stringify({ date, courtId: "komarova-1", branchId: "komarova", startMin: 8 * 60, endMin: 9 * 60, weeks: 4, clientId: 1 }),
            });
            setMessage(`Создано броней: ${r.created.length}. Пропущено занятых недель: ${r.skipped.length}.`);
          }}
        >
          Поставить серию на 4 недели, 08:00
        </button>
        <button
          className="btn btn-ghost"
          onClick={async () => {
            await api("/api/waitlist", {
              method: "POST",
              body: JSON.stringify({ courtId: "komarova-1", branchId: "komarova", startAt: `${date}T19:00:00+06:00`, clientId: 2 }),
            });
            await load();
          }}
        >
          В лист ожидания
        </button>
      </div>
      <div className="card overflow-hidden">
        {rows.map((row) => (
          <div key={row.id} className="px-4 py-2 border-b border-[var(--line)]">
            {row.last_name} {row.first_name} · {row.court_id} · {row.start_at}
          </div>
        ))}
      </div>
    </div>
  );
}
