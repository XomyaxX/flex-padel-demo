"use client";

import { CircleDot, Dumbbell, Goal } from "lucide-react";
import { useEffect, useState } from "react";
import { DemoDataBadge } from "@/components/DemoDataBadge";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/time";

type Shift = { id: string; cash_total: number; card_total: number; sbp_total: number; cash_open: number; opened_at?: string } | null;
type Hit = { id: number; last_name: string; first_name: string; phone: string };
type Line = { kind: string; note: string; amount: number };

const PRODUCTS: { kind: string; note: string; amount: number; icon: typeof Goal }[] = [
  { kind: "racket", note: "Ракетка", amount: 300, icon: Dumbbell },
  { kind: "balls", note: "Мячи, 3 шт", amount: 100, icon: Goal },
  { kind: "balls", note: "Мячи, 20 шт", amount: 600, icon: Goal },
  { kind: "balls", note: "Мячи, 50 шт", amount: 1000, icon: Goal },
  { kind: "cannon", note: "Пушка, час", amount: 500, icon: CircleDot },
];

export default function CashPage() {
  const [shift, setShift] = useState<Shift>(null);
  const [cashOpen, setCashOpen] = useState("5000");
  const [cashClose, setCashClose] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [client, setClient] = useState<Hit | null>(null);
  const [cart, setCart] = useState<Line[]>([]);
  const [method, setMethod] = useState<"cash" | "card" | "sbp">("cash");
  const [message, setMessage] = useState("");
  const [demo, setDemo] = useState(false);

  const load = () => api<{ shift: Shift }>("/api/cash").then((r) => setShift(r.shift));
  useEffect(() => {
    load().catch((e: Error) => setMessage(e.message));
    api<{ demo?: boolean }>("/api/me").then((me) => setDemo(Boolean(me.demo))).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = window.setTimeout(() => {
      api<{ clients: Hit[] }>(`/api/search?q=${encodeURIComponent(query)}`).then((r) => setHits(r.clients)).catch(() => undefined);
    }, 150);
    return () => window.clearTimeout(t);
  }, [query]);

  const total = cart.reduce((sum, line) => sum + line.amount, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="display text-3xl">Касса смены</div>
        <DemoDataBadge show={demo} />
      </div>
      <Hint id="cash" text="Найдите клиента по имени или телефону, добавьте товары в чек и выберите способ оплаты. Банковские кнопки перенесены в «Интеграции»." />
      <div className="card p-3">
        {shift ? `Смена открыта. Наличные ${formatMoney(shift.cash_total)}, карта ${formatMoney(shift.card_total)}, СБП ${formatMoney(shift.sbp_total)}.` : "Смена закрыта. Откройте её с разменом, иначе продажа не пройдёт."}
      </div>
      {message ? <div className="card p-3">{message}</div> : null}
      {!shift ? (
        <div className="cash-open-row flex gap-2 items-end">
          <label className="flex flex-col gap-1">
            Размен, ₽
            <input className="field" value={cashOpen} onChange={(e) => setCashOpen(e.target.value)} />
            <span className="muted text-xs">Сколько наличных лежит в ящике утром.</span>
          </label>
          <button className="btn btn-accent cash-open-btn" onClick={async () => { await api("/api/cash", { method: "POST", body: JSON.stringify({ action: "open", cashOpen: Number(cashOpen) }) }); await load(); }}>
            Открыть смену
          </button>
        </div>
      ) : null}
      <div className="grid lg:grid-cols-[1.2fr_.8fr] gap-4">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            Клиент
            <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Имя или телефон" aria-label="Имя или телефон" />
            <span className="muted text-xs">Начните вводить фамилию или номер.</span>
          </label>
          {hits.map((hit) => (
            <button key={hit.id} className="btn btn-ghost justify-start" onClick={() => { setClient(hit); setQuery(`${hit.last_name} ${hit.first_name}`); setHits([]); }}>
              {hit.last_name} {hit.first_name} · {hit.phone}
            </button>
          ))}
          {client ? <div className="muted">В чеке: {client.last_name} {client.first_name}</div> : null}
          <div className="flex flex-wrap gap-2">
            {PRODUCTS.map((product) => {
              const Icon = product.icon;
              return (
                <button key={product.note} className="btn btn-ghost" onClick={() => setCart((rows) => [...rows, product])}>
                  <Icon size={16} /> {product.note} · {formatMoney(product.amount)}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost" onClick={async () => { if (!client) return setMessage("Сначала выберите клиента"); await api("/api/cash", { method: "POST", body: JSON.stringify({ action: "membership", clientId: client.id, kind: "hours", title: "Пакет 10 часов", hours: 10 }) }); setMessage("Абонемент записан"); }}>Абонемент 10 часов · {formatMoney(12000)}</button>
            <button className="btn btn-ghost" onClick={async () => { if (!client) return setMessage("Сначала выберите клиента"); await api("/api/cash", { method: "POST", body: JSON.stringify({ action: "membership", clientId: client.id, kind: "certificate", title: "Сертификат 3 000 ₽", balance: 3000 }) }); setMessage("Сертификат записан"); }}>Сертификат · {formatMoney(3000)}</button>
            <button className="btn btn-ghost" onClick={async () => { if (!client) return setMessage("Сначала выберите клиента"); await api("/api/cash", { method: "POST", body: JSON.stringify({ action: "membership", clientId: client.id, kind: "deposit", title: "Депозит 5 000 ₽", balance: 5000 }) }); setMessage("Депозит записан"); }}>Депозит · {formatMoney(5000)}</button>
          </div>
        </div>
        <div className="card p-4 flex flex-col gap-3">
          <div className="display text-2xl">Чек</div>
          {cart.length === 0 ? <div className="muted">Добавьте товар слева.</div> : null}
          {cart.map((line, i) => (
            <div key={`${line.note}-${i}`} className="flex justify-between">
              <span>{line.note}</span>
              <span>{formatMoney(line.amount)}</span>
            </div>
          ))}
          <div className="flex justify-between font-semibold">
            <span>Итого</span>
            <span>{formatMoney(total)}</span>
          </div>
          <div className="seg">
            {([["cash", "Наличные"], ["card", "Карта"], ["sbp", "СБП"]] as const).map(([id, label]) => (
              <button key={id} data-on={method === id} onClick={() => setMethod(id)}>{label}</button>
            ))}
          </div>
          <button
            className="btn btn-accent"
            onClick={async () => {
              if (!shift) return setMessage("Сначала откройте смену");
              for (const line of cart) {
                await api("/api/cash", { method: "POST", body: JSON.stringify({ action: "sale", kind: line.kind, method, amount: line.amount, note: line.note, clientId: client?.id ?? null }) });
              }
              setCart([]);
              setMessage("Чек пробит");
              await load();
            }}
          >
            Пробить чек
          </button>
        </div>
      </div>
      {shift ? (
        <div className="flex gap-2 items-end">
          <label className="flex flex-col gap-1">
            Пересчёт ящика, ₽
            <input className="field" value={cashClose} onChange={(e) => setCashClose(e.target.value)} />
            <span className="muted text-xs">Сверьте с суммой размена и наличных продаж.</span>
          </label>
          <button
            className="btn btn-accent"
            onClick={async () => {
              const counted = cashClose === "" ? shift.cash_open + shift.cash_total : Number(cashClose);
              const r = await api<{ expected: number; delta: number; note: string }>("/api/cash", { method: "POST", body: JSON.stringify({ action: "close", cashClose: counted }) });
              setMessage(`Z-отчёт: ожидали ${formatMoney(r.expected)}, расхождение ${formatMoney(r.delta)}. ${r.note}`);
              await load();
            }}
          >
            Закрыть смену
          </button>
        </div>
      ) : null}
    </div>
  );
}
