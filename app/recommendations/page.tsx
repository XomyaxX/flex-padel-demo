"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Cake, Clock, CreditCard, GraduationCap, Package, Sparkles, Tag, Trophy, Undo2, UserPlus, Users } from "lucide-react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { REC_LABEL, STATUS_LABEL, type RecStatus, type RecType } from "@/lib/recommendations";

type Row = {
  id: string;
  clientName: string;
  initials?: string;
  type: RecType;
  typeLabel: string;
  reason: string;
  score: number;
  channel: string;
  status: string;
  preview: string;
  payload?: { slot?: string; court?: string; price?: string };
};

type Metrics = {
  conversion: { type: string; label: string; sent: number; booked: number }[];
  revenue: number;
  utilizationLift: number;
  labelled?: boolean;
  demoData?: boolean;
};

const ICONS: Record<RecType, typeof Clock> = {
  usual_slot: Clock,
  cheap_window: Tag,
  partner: Users,
  league_match: Trophy,
  tournament: Trophy,
  coach: GraduationCap,
  rental: Package,
  membership: CreditCard,
  birthday: Cake,
  spa: Sparkles,
  friend: UserPlus,
  winback: Undo2,
};

export default function RecommendationsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [draftReason, setDraftReason] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [leaving, setLeaving] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ids: string[]; text: string } | null>(null);

  const load = useCallback(() => api<{ rows: Row[] }>("/api/recommendations").then((data) => setRows(data.rows)), []);
  useEffect(() => {
    load().catch(() => undefined);
    api<Metrics>("/api/recommendation-metrics").then(setMetrics).catch(() => undefined);
  }, [load]);

  const visible = useMemo(
    () => rows.filter((row) => (typeFilter === "all" || row.type === typeFilter) && (statusFilter === "all" || row.status === statusFilter)),
    [rows, statusFilter, typeFilter],
  );
  const groups = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const row of visible) map.set(row.type, [...(map.get(row.type) ?? []), row]);
    return [...map.entries()];
  }, [visible]);

  const decide = useCallback(async (status: string, ids?: string[]) => {
    const target = ids ?? (visible[active] ? [visible[active].id] : []);
    if (!target.length) return;
    setError("");
    setLeaving(target[0] ?? null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 180));
      await api("/api/recommendations", { method: "PATCH", body: JSON.stringify({ ids: target, status, reason: ids ? undefined : draftReason }) });
      setPicked([]);
      setToast({ ids: target, text: status === "declined" ? "Отклонено" : "Подтверждено" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не получилось");
    } finally {
      setLeaving(null);
    }
  }, [active, draftReason, load, visible]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (event.key === "j") setActive((value) => Math.min(visible.length - 1, value + 1));
      if (event.key === "k") setActive((value) => Math.max(0, value - 1));
      if (event.key === "a") decide("approved").catch(() => undefined);
      if (event.key === "d") decide("declined").catch(() => undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, visible.length]);

  const current = visible[active] ?? visible[0];
  useEffect(() => {
    const draft = visible.findIndex((row) => row.status === "draft");
    if (draft >= 0 && visible[active]?.status !== "draft") setActive(draft);
  }, [active, visible]);
  useEffect(() => {
    setDraftReason(current?.reason ?? "");
  }, [current?.id, current?.reason]);

  const channel = current?.channel === "telegram" ? "Telegram" : current?.channel === "sms" ? "SMS" : "Пуш";
  const offer = current?.payload;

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
      <div className="grid md:grid-cols-3 gap-3">
        <div className="card p-4"><div className="muted text-sm">Выручка по броням</div><div className="display text-2xl">{metrics?.revenue ?? "—"} ₽</div></div>
        <div className="card p-4"><div className="muted text-sm">Прирост загрузки</div><div className="display text-2xl">{metrics?.utilizationLift ?? "—"}%</div></div>
        <div className="card p-4"><div className="muted text-sm">Конверсия лидеров</div><div className="text-sm mt-1">{[...(metrics?.conversion ?? [])].sort((a, b) => b.booked - a.booked).slice(0, 3).map((row) => `${row.label} ${row.booked}/${row.sent}`).join(" · ") || "—"}</div></div>
      </div>
      <div className="muted text-sm">{metrics?.labelled || metrics?.demoData ? "Учебные цифры: выручка оценена по броням, загрузка кортов — учебная оценка." : "Выручка оценена по подтверждённым броням."}</div>
      <div className="flex flex-wrap gap-2">
        <button className={`btn ${typeFilter === "all" ? "btn-accent" : "btn-ghost"}`} onClick={() => setTypeFilter("all")}>Все типы</button>
        {Object.entries(REC_LABEL).map(([type, label]) => (
          <button key={type} className={`btn ${typeFilter === type ? "btn-accent" : "btn-ghost"}`} onClick={() => { setTypeFilter(type); setActive(0); }}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={`btn ${statusFilter === "all" ? "btn-accent" : "btn-ghost"}`} onClick={() => setStatusFilter("all")}>Все статусы</button>
        {Object.entries(STATUS_LABEL).map(([status, label]) => (
          <button key={status} className={`btn ${statusFilter === status ? "btn-accent" : "btn-ghost"}`} onClick={() => { setStatusFilter(status); setActive(0); }}>{label}</button>
        ))}
      </div>
      {error ? <div className="card p-3">{error}</div> : null}
      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-4">
        <div className="flex flex-col gap-4">
          {groups.map(([type, items]) => {
            const Icon = ICONS[type as RecType] ?? Clock;
            return (
              <section key={type} className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sm">
                  <span className={`type-dot type-${type}`}><Icon size={14} /></span>
                  <strong>{REC_LABEL[type as RecType]}</strong>
                  <span className="muted">{items.length}</span>
                </div>
                {items.map((row) => {
                  const index = visible.findIndex((item) => item.id === row.id);
                  return (
                    <button
                      key={row.id}
                      className={`card p-3 text-left rec-card ${index === active ? "outline outline-2 outline-[var(--accent)]" : ""} ${leaving === row.id ? "rec-out" : ""}`}
                      onClick={() => setActive(index)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setPicked((prev) => (prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id]));
                      }}
                    >
                      <div className="flex justify-between gap-2 items-center">
                        <span className="inline-flex items-center gap-2"><span className="avatar">{row.initials ?? row.clientName.slice(0, 2)}</span><strong>{row.clientName}</strong></span>
                        <span className={`chip chip-${row.status}`}>{STATUS_LABEL[row.status as RecStatus] ?? row.status}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-sm">
                        <span>{row.score}%</span>
                        <span className="meter flex-1"><span style={{ width: `${row.score}%` }} /></span>
                      </div>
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
                  );
                })}
              </section>
            );
          })}
        </div>
        <div className="card p-4 flex flex-col gap-3">
          <div className="display text-xl">Симулятор</div>
          <div className="muted text-sm">Так сообщение увидит клиент. Доставка пока учебная.</div>
          <div className="phone">
            <div className="phone-bar">{channel}</div>
            <div className="bubble">
              <strong>Flex Padel</strong>
              <div>{draftReason || "Выберите карточку"}</div>
              {offer?.slot ? <div className="mt-2 text-sm">{offer.slot} · {offer.court} · {offer.price}</div> : null}
            </div>
          </div>
          <label className="text-sm muted">Текст для клиента
            <textarea className="mt-1 w-full rounded-xl border border-[var(--line)] bg-transparent p-2" rows={3} value={draftReason} onChange={(event) => setDraftReason(event.target.value)} />
          </label>
          <button className="btn btn-accent" onClick={() => decide("approved")}>Подтвердить</button>
          <button className="btn btn-ghost" onClick={() => decide("declined")}>Отклонить</button>
        </div>
      </div>
      {toast ? (
        <div className="toast">
          <span>{toast.text}</span>
          <button className="btn btn-ghost" onClick={() => api("/api/recommendations", { method: "PATCH", body: JSON.stringify({ ids: toast.ids, undo: true }) }).then(() => { setToast(null); return load(); })}>Отменить</button>
        </div>
      ) : null}
    </div>
  );
}
