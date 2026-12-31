"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

type Metrics = {
  conversion: { type: string; label: string; sent: number; booked: number }[];
  revenue: number;
  utilizationLift: number;
};

export default function JournalPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  useEffect(() => {
    api<Metrics>("/api/recommendation-metrics").then(setMetrics).catch(() => undefined);
  }, []);
  return (
    <div className="p-4 flex flex-col gap-4 page-in">
      <Hint id="rec-journal" text="Журнал показывает, какие типы рекомендаций доходят до брони и сколько выручки им можно приписать." />
      <div className="display text-3xl">Журнал рекомендаций</div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="card p-4"><div className="muted">Выручка по броням</div><div className="display text-3xl">{metrics?.revenue ?? "—"} ₽</div></div>
        <div className="card p-4"><div className="muted">Прирост загрузки кортов</div><div className="display text-3xl">{metrics?.utilizationLift ?? "—"}%</div></div>
      </div>
      <div className="card p-4">
        {(metrics?.conversion ?? []).map((row) => (
          <div key={row.type} className="py-2 border-b border-[var(--line)] flex justify-between">
            <span>{row.label}</span>
            <span>{row.booked} из {row.sent}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
