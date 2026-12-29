"use client";

import { useEffect, useState } from "react";
import { DemoDataBadge } from "@/components/DemoDataBadge";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/time";

const KIND: Record<string, string> = {
  rental: "Аренда",
  training: "Тренировки",
  tournament: "Турниры",
  corporate: "Корпоративы",
};
const PAY: Record<string, string> = {
  paid: "Оплачено",
  prepaid: "Предоплата",
  debt: "Долг",
  refund: "Возврат",
};

type Finance = {
  totals: { today: number; week: number; month: number };
  byBranch: { branch_id: string; amount: number }[];
  byKind: { kind: string; amount: number }[];
  statuses: { payment_status: string; n: number; amount: number }[];
  occupancy: { branch_id: string; pct: number; bookedHours: number }[];
  cashShift: number;
};

export default function FinancePage() {
  const [data, setData] = useState<Finance | null>(null);
  const [error, setError] = useState("");
  const [owner, setOwner] = useState(false);
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    api<Finance>("/api/finance").then(setData).catch((e: Error) => setError(e.message));
    api<{ role: string; demo?: boolean }>("/api/me").then((me) => {
      setOwner(me.role === "owner" && !me.demo);
      setDemo(Boolean(me.demo));
    }).catch(() => undefined);
  }, []);
  if (error) return <div className="card p-4">{error}</div>;
  if (!data) return <div className="muted">Считаем кассу…</div>;
  const kindTotal = data.byKind.reduce((sum, row) => sum + row.amount, 0) || 1;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="display text-3xl">Финансы</div>
          <DemoDataBadge show={demo} />
        </div>
        {owner ? (
          <button
            className="btn btn-accent"
            type="button"
            onClick={async () => {
              const res = await fetch("/api/backup");
              if (!res.ok) {
                const body = await res.json().catch(() => ({ error: "Не удалось скачать" }));
                window.dispatchEvent(new CustomEvent("fp-toast", { detail: body.error || "Не удалось скачать" }));
                return;
              }
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "flex-padel-backup.json";
              link.click();
              URL.revokeObjectURL(url);
            }}
          >
            Скачать резервную копию
          </button>
        ) : null}
      </div>
      <Hint id="finance-backup" text="Владелец скачивает снимок базы кнопкой справа. Удалённые клиенты и брони лежат в корзине на странице клиентов и восстанавливаются оттуда." />
      <div className="grid md:grid-cols-4 gap-3">
        <Tile label="Сегодня" value={formatMoney(data.totals.today)} />
        <Tile label="Неделя" value={formatMoney(data.totals.week)} />
        <Tile label="Месяц" value={formatMoney(data.totals.month)} />
        <Tile label="Касса смены" value={formatMoney(data.cashShift)} />
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="display text-xl mb-2">Филиалы</div>
          {data.byBranch.map((b) => (
            <div key={b.branch_id} className="flex justify-between py-1">
              <span>{b.branch_id === "komarova" ? "Комарова" : "24-я линия"}</span>
              <span>{formatMoney(b.amount)}</span>
            </div>
          ))}
        </div>
        <div className="card p-4">
          <div className="display text-xl mb-3">Статьи выручки</div>
          {data.byKind.map((b) => {
            const share = Math.round((b.amount / kindTotal) * 100);
            return (
              <div key={b.kind} className="mb-3">
                <div className="flex justify-between text-sm mb-1">
                  <span>{KIND[b.kind] ?? b.kind}</span>
                  <span>
                    {formatMoney(b.amount)} · {share}%
                  </span>
                </div>
                <div className="meter">
                  <span style={{ width: `${share}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="card p-4">
          <div className="display text-xl mb-2">Оплаты</div>
          {data.statuses.map((s) => (
            <div key={s.payment_status} className="flex justify-between py-1">
              <span>
                {PAY[s.payment_status] ?? s.payment_status} · {s.n}
              </span>
              <span>{formatMoney(s.amount)}</span>
            </div>
          ))}
        </div>
        <div className="card p-4">
          <div className="display text-xl mb-3">Загрузка кортов сегодня</div>
          {data.occupancy.map((o) => (
            <div key={o.branch_id} className="mb-3">
              <div className="flex justify-between text-sm mb-1">
                <span>{o.branch_id === "komarova" ? "Комарова" : "24-я линия"}</span>
                <span>
                  {o.pct}% · {Math.round(o.bookedHours)} ч
                </span>
              </div>
              <div className="meter meter-ok">
                <span style={{ width: `${Math.min(100, o.pct)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <div className="muted">{label}</div>
      <div className="display text-3xl">{value}</div>
    </div>
  );
}
