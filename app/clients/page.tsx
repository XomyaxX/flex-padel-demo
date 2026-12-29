"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/time";
import { SEGMENT_LABEL, type ClientRow } from "@/lib/types";

const FILTERS = [
  ["", "Все"],
  ["frequent", "Частые"],
  ["vip", "VIP редкие"],
  ["tournament", "Турнирные"],
  ["sleeping", "Спящие"],
  ["newbie", "Новички"],
];

export default function ClientsPage() {
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [demo, setDemo] = useState(false);
  const [trash, setTrash] = useState<{ clients: { id: number; last_name: string; first_name: string; phone: string }[]; bookings: { id: string; title: string; client_name: string | null; start_at: string }[] }>({ clients: [], bookings: [] });

  const loadTrash = () => api<typeof trash>("/api/trash").then(setTrash).catch(() => undefined);

  useEffect(() => {
    const t = window.setTimeout(() => {
      api<{ total: number; rows: ClientRow[] }>(
        `/api/clients?q=${encodeURIComponent(q)}&segment=${segment}&page=${page}&limit=30`,
      ).then((r) => {
        setRows(r.rows);
        setTotal(r.total);
        setLoading(false);
      }).catch((e) => {
        setLoading(false);
        window.dispatchEvent(new CustomEvent("fp-toast", {
          detail: { text: e instanceof Error && e.message === "Нет сети" ? "Нет сети. Можно повторить." : "Не удалось загрузить клиентов", undo: false, retry: true },
        }));
      });
    }, 120);
    const retry = () => setReload((n) => n + 1);
    window.addEventListener("fp-retry", retry);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("fp-retry", retry);
    };
  }, [q, segment, page, reload]);

  useEffect(() => {
    loadTrash();
    api<{ demo?: boolean }>("/api/me").then((me) => setDemo(Boolean(me.demo))).catch(() => undefined);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="display text-3xl">Клиенты</div>
          <div className="muted">{loading ? "Загружаем базу…" : `${total.toLocaleString("ru-RU")} человек в базе`}</div>
        </div>
        {demo ? null : <Link className="btn btn-ghost" href="/clients/import">Импорт</Link>}
      </div>
      <Hint id="clients-trash" text="Удаление клиента или брони прячет запись в корзину внизу. Оттуда её можно вернуть." />
      <div className="flex flex-wrap gap-2">
        <label className="flex flex-col gap-1 max-w-sm w-full">
          Поиск
          <input className="field" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <span className="muted text-xs">Фамилия, имя или телефон.</span>
        </label>
        {FILTERS.map(([id, label]) => (
          <button key={id} className={`btn ${segment === id ? "btn-accent" : "btn-ghost"}`} onClick={() => { setSegment(id); setPage(1); }}>
            {label}
          </button>
        ))}
      </div>
      <div className="card overflow-hidden">
        {!loading && rows.length === 0 ? <div className="p-4">Клиенты не найдены. Проверьте фамилию, имя или телефон.</div> : null}
        {rows.map((c) => (
          <Link
            key={c.id}
            href={`/clients/${c.id}`}
            data-client={c.id}
            data-phone={c.phone}
            className="flex items-center gap-3 px-4 py-3 border-b border-[var(--line)]"
          >
            <div className="flex-1">
              <div className="font-semibold">
                {c.last_name} {c.first_name} {c.patronymic}
              </div>
              <div className="muted text-sm">
                {c.phone} · ур. {Number(c.skill).toFixed(1)} · {SEGMENT_LABEL[c.segment] ?? c.segment}
              </div>
            </div>
            <div className="text-right">
              {c.ltv != null ? <div>{formatMoney(c.ltv)}</div> : null}
              <div className="muted text-sm">{c.visit_count} визитов</div>
            </div>
          </Link>
        ))}
      </div>
      <div className="flex gap-2">
        <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Назад
        </button>
        <button className="btn btn-ghost" disabled={page * 30 >= total} onClick={() => setPage((p) => p + 1)}>
          Дальше
        </button>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Корзина</div>
        {trash.clients.length === 0 && trash.bookings.length === 0 ? <div className="muted">Удалённых записей нет.</div> : null}
        {trash.clients.map((client) => (
          <div key={client.id} className="flex items-center justify-between gap-2 py-2 border-b border-[var(--line)]">
            <span>{client.last_name} {client.first_name} · {client.phone}</span>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={async () => {
                await api(`/api/clients/${client.id}`, { method: "PATCH", body: JSON.stringify({ action: "restore" }) });
                await loadTrash();
                setPage(1);
              }}
            >
              Вернуть
            </button>
          </div>
        ))}
        {trash.bookings.map((booking) => (
          <div key={booking.id} className="flex items-center justify-between gap-2 py-2 border-b border-[var(--line)]">
            <span>{booking.title} · {booking.client_name ?? "без клиента"}</span>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={async () => {
                await api(`/api/bookings/${booking.id}`, { method: "PATCH", body: JSON.stringify({ action: "restore" }) });
                await loadTrash();
              }}
            >
              Вернуть бронь
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
