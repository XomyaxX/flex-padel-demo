"use client";

import { useEffect, useState } from "react";
import { DemoDataBadge } from "@/components/DemoDataBadge";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/time";

type Report = {
  revenue: { kind: string; branch_id: string; amount: number }[];
  coaches: { name: string; sessions: number; revenue: number }[];
  cohorts: { segment: string; n: number; risk: number }[];
  canSeeFinance: boolean;
  demoData?: boolean;
};

export default function DashboardPage() {
  const [data, setData] = useState<Report | null>(null);
  useEffect(() => {
    api<Report>("/api/reports").then(setData).catch(() => undefined);
  }, []);
  if (!data) return <div className="muted">Собираем сводку…</div>;
  const total = data.revenue.reduce((sum, row) => sum + row.amount, 0);
  const risk = data.cohorts.reduce((sum, row) => sum + row.risk, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="display text-3xl">Сводка владельца</div>
        <DemoDataBadge show={Boolean(data.demoData)} />
      </div>
      <Hint id="dashboard" text="Здесь короткая картина клуба: выручка, загрузка тренеров и клиенты, которые давно не приходили. Подробности — в отчётах." />
      <div className="grid md:grid-cols-3 gap-3">
        <div className="card p-4">Выручка {data.canSeeFinance ? formatMoney(total) : "скрыта"}</div>
        <div className="card p-4">Тренеры в отчёте: {data.coaches.length}</div>
        <div className="card p-4">Риск ухода: {risk}</div>
      </div>
    </div>
  );
}
