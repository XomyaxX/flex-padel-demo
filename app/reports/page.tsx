"use client";

import { useEffect, useMemo, useState } from "react";
import { DemoDataBadge } from "@/components/DemoDataBadge";
import { Hint } from "@/components/Hint";
import { RuDateField } from "@/components/RuDateField";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/time";

const KIND: Record<string, string> = { rental: "Аренда", training: "Тренировка", tournament: "Турнир", corporate: "Корпоратив" };
const BRANCH: Record<string, string> = { komarova: "Комарова", line24: "24-я линия" };
const SEGMENT: Record<string, string> = { sleeping: "Давно не были", vip: "VIP", regular: "Постоянные", tournament: "Турнирные", newbie: "Новые", frequent: "Частые" };

type Report = {
  heat: { dow: number; hour: number; court_id: string; n: number; revenue: number }[];
  revenue: { kind: string; branch_id: string; amount: number }[];
  coaches: { id: string; name: string; sessions: number; hours: number; revenue: number; mode: string; rate: number }[];
  cohorts: { segment: string; n: number; risk: number }[];
  canSeeFinance: boolean;
  canSeePay?: boolean;
  canEditRates?: boolean;
  demoData?: boolean;
};

export default function ReportsPage() {
  const [range, setRange] = useState("week");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [branch, setBranch] = useState("all");
  const [court, setCourt] = useState("all");
  const [showZero, setShowZero] = useState(false);
  const [data, setData] = useState<Report | null>(null);
  const [tip, setTip] = useState("");
  const [demo, setDemo] = useState(false);

  const query = useMemo(() => {
    const params = new URLSearchParams({ range, branch, court });
    if (range === "custom") {
      params.set("from", from);
      params.set("to", to);
    }
    return params.toString();
  }, [range, from, to, branch, court]);

  useEffect(() => {
    api<{ demo?: boolean }>("/api/me").then((me) => setDemo(Boolean(me.demo))).catch(() => undefined);
  }, []);

  useEffect(() => {
    api<Report>(`/api/reports?${query}`).then(setData).catch(() => undefined);
  }, [query]);

  if (!data) return <div className="card p-4 muted">Собираем отчёт…</div>;
  const hours = Array.from({ length: 17 }, (_, i) => i + 7);
  const days = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const grid = days.map((_, dow) => hours.map((hour) => data.heat.filter((cell) => cell.dow === dow && cell.hour === hour)));
  const max = Math.max(1, ...grid.flat().map((cells) => cells.reduce((sum, cell) => sum + cell.n, 0)));
  const maxRevenue = Math.max(1, ...data.revenue.map((row) => row.amount));
  const coaches = data.coaches.filter((c) => showZero || c.sessions > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="display text-3xl">Отчёты</div>
        <DemoDataBadge show={demo || Boolean(data.demoData)} />
      </div>
      <Hint id="reports" text="Выберите период, филиал и корт. Наведите на клетку — увидите число броней и сумму. Ставку тренера можно поменять прямо в таблице." />
      <div className="flex flex-wrap gap-2">
        {[["today", "Сегодня"], ["week", "Неделя"], ["month", "Месяц"], ["custom", "Произвольно"]].map(([id, label]) => (
          <button key={id} className={`btn ${range === id ? "btn-accent" : "btn-ghost"}`} onClick={() => setRange(id)}>{label}</button>
        ))}
        <label className="flex flex-col gap-1">
          Филиал
          <select className="field" value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="all">Все филиалы</option>
            <option value="komarova">Комарова</option>
            <option value="line24">24-я линия</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Корт
          <select className="field" value={court} onChange={(e) => setCourt(e.target.value)}>
            <option value="all">Все корты</option>
            {[1, 2, 3, 4, 5, 6].flatMap((n) => [`komarova-${n}`, `line24-${n}`]).map((id) => (
              <option key={id} value={id}>{id.startsWith("line") ? "24-я линия" : "Комарова"} · корт {id.split("-")[1]}</option>
            ))}
          </select>
        </label>
      </div>
      {range === "custom" ? (
        <div className="flex gap-3">
          <RuDateField label="С" helper="дд.мм.гггг" value={from} onChange={setFrom} />
          <RuDateField label="По" helper="дд.мм.гггг" value={to} onChange={setTo} />
        </div>
      ) : null}
      <div className="card p-4">
        <div className="font-semibold mb-2">Загрузка по часам</div>
        <div className="heat-scroll">
        <div className="grid gap-1 heat-grid" style={{ gridTemplateColumns: `32px repeat(${hours.length}, 18px)` }}>
          <div />
          {hours.map((hour) => <div key={hour} className="muted text-[10px] text-center">{hour}</div>)}
          {grid.map((row, dow) => (
            <div key={days[dow]} className="contents">
              <div className="muted text-xs">{days[dow]}</div>
              {row.map((cells, i) => {
                const n = cells.reduce((sum, cell) => sum + cell.n, 0);
                const revenue = cells.reduce((sum, cell) => sum + cell.revenue, 0);
                return (
                  <button
                    key={`${dow}-${hours[i]}`}
                    title={`${days[dow]} ${hours[i]}:00 · ${n} брон. · ${formatMoney(revenue)}`}
                    onMouseEnter={() => setTip(`${days[dow]} ${hours[i]}:00 · ${n} брон. · ${formatMoney(revenue)}`)}
                    style={{ width: 18, height: 18, border: 0, background: `color-mix(in srgb, #ece031 ${Math.round((n / max) * 100)}%, #20282d)` }}
                  />
                );
              })}
            </div>
          ))}
        </div>
        </div>
        <div className="flex items-center gap-2 mt-3 text-sm">
          <span className="muted">Меньше</span>
          {[0, 25, 50, 75, 100].map((p) => (
            <span key={p} style={{ width: 18, height: 18, background: `color-mix(in srgb, #ece031 ${p}%, #20282d)` }} />
          ))}
          <span className="muted">Больше</span>
        </div>
        {tip ? <div className="mt-2">{tip}</div> : null}
      </div>
      {data.canSeeFinance ? (
        <div className="card p-4">
          <div className="font-semibold mb-3">Выручка</div>
          {data.revenue.map((row) => (
            <div key={`${row.kind}-${row.branch_id}`} className="mb-2">
              <div className="flex justify-between text-sm">
                <span>{KIND[row.kind] ?? row.kind} · {BRANCH[row.branch_id] ?? row.branch_id}</span>
                <span>{formatMoney(row.amount)}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-2)] overflow-hidden">
                <div style={{ width: `${Math.round((row.amount / maxRevenue) * 100)}%`, height: "100%", background: "#ece031" }} />
              </div>
            </div>
          ))}
          {demo ? null : <div className="flex gap-2 mt-3">
            <button className="btn btn-ghost" onClick={() => {
              const lines = ["Тип,Филиал,Сумма", ...data.revenue.map((r) => `${KIND[r.kind] ?? r.kind},${BRANCH[r.branch_id] ?? r.branch_id},${r.amount}`)];
              const blob = new Blob([lines.join("\n")], { type: "text/csv" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = "revenue.csv";
              a.click();
            }}>Скачать CSV</button>
            <button className="btn btn-ghost" type="button" onClick={() => {
              const lines = ["Тип,Филиал,Сумма", ...data.revenue.map((r) => `${r.kind},${r.branch_id},${r.amount}`)];
              const blob = new Blob([lines.join("\n")], { type: "text/csv" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = "demo-report.csv";
              a.click();
            }}>Скачать отчёт</button>
          </div>}
        </div>
      ) : null}
      <div className="card p-4">
        <div className="flex justify-between mb-2">
          <div className="font-semibold">Зарплата тренеров</div>
          <button className="btn btn-ghost" onClick={() => setShowZero((v) => !v)}>{showZero ? "Скрыть нулевые" : "Показать нулевые"}</button>
        </div>
        {coaches.map((c) => {
          const pay = c.mode === "hourly" ? Math.round(c.hours * c.rate) : Math.round(c.revenue * (c.rate / 100));
          return (
            <div key={c.id} className="grid md:grid-cols-[1fr_auto_auto_auto_auto] gap-2 items-center py-2 border-b border-[var(--line)]">
              <span>{c.name}</span>
              <span className="muted">{c.sessions} занят.</span>
              {data.canEditRates ? (
                <select className="field" value={c.mode} onChange={async (e) => { await api("/api/reports", { method: "PATCH", body: JSON.stringify({ trainerId: c.id, mode: e.target.value, value: c.rate }) }); setData(await api<Report>(`/api/reports?${query}`)); }}>
                  <option value="percent">%</option>
                  <option value="hourly">₽/час</option>
                </select>
              ) : <span className="muted">{c.mode === "hourly" ? "₽/час" : "%"}</span>}
              {data.canEditRates ? (
                <input className="field w-20" defaultValue={c.rate} onBlur={async (e) => { await api("/api/reports", { method: "PATCH", body: JSON.stringify({ trainerId: c.id, mode: c.mode, value: Number(e.target.value) }) }); setData(await api<Report>(`/api/reports?${query}`)); }} />
              ) : <span>{data.canSeePay ? c.rate : "—"}</span>}
              <span className="whitespace-nowrap">{data.canSeePay ? formatMoney(pay) : ""}</span>
            </div>
          );
        })}
      </div>
      <div className="card p-4">
        <div className="font-semibold mb-2">Риск ухода</div>
        {data.cohorts.map((c) => (
          <div key={c.segment} className="flex justify-between py-1">
            <span>{SEGMENT[c.segment] ?? c.segment}</span>
            <span>{c.n} · риск {c.risk}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
