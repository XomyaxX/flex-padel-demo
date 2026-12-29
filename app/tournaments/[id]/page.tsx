"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatMoney, ruDate } from "@/lib/time";
import { SEGMENT_LABEL } from "@/lib/types";

type Strategy = "attendance" | "vip" | "balance";

type Candidate = {
  id: number;
  last_name: string;
  first_name: string;
  phone: string;
  probability: number;
  reason: string;
  script: string;
  segment: string;
  ltv?: number;
  avg_check?: number;
};

const STRATEGIES: { id: Strategy; label: string }[] = [
  { id: "attendance", label: "Макс. явка 90%+" },
  { id: "vip", label: "VIP высокий чек" },
  { id: "balance", label: "Баланс" },
];

export default function TournamentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState("");
  const [filled, setFilled] = useState(0);
  const [capacity, setCapacity] = useState(20);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [active, setActive] = useState<Candidate | null>(null);
  const [strategy, setStrategy] = useState<Strategy>("balance");
  const [when, setWhen] = useState("");

  const load = useCallback(async () => {
    const detail = await api<{ tournament: { name: string; capacity: number; start_at: string }; filled: number }>(`/api/tournaments/${id}`);
    const ranked = await api<{ candidates: Candidate[]; filled: number; capacity: number }>(
      `/api/tournaments/${id}/candidates?strategy=${strategy}`,
    );
    setName(detail.tournament.name);
    setWhen(String(detail.tournament.start_at));
    setFilled(ranked.filled);
    setCapacity(ranked.capacity);
    setCandidates(ranked.candidates);
    setActive(ranked.candidates[0] ?? null);
  }, [id, strategy]);

  useEffect(() => {
    load();
  }, [load]);

  async function outcome(kind: string) {
    if (!active) return;
    const res = await api<{ filled: number }>(`/api/tournaments/${id}/call`, {
      method: "POST",
      body: JSON.stringify({ clientId: active.id, outcome: kind }),
    });
    setFilled(res.filled);
    setCandidates((list) => {
      const next = list.filter((c) => c.id !== active.id);
      setActive(next[0] ?? null);
      return next;
    });
  }

  return (
    <div className="grid lg:grid-cols-[1.1fr_.9fr] gap-4">
      <div className="card p-5">
        <div className="muted">Умный подбор и обзвон</div>
        <div className="display text-3xl">{name}</div>
        <Link className="btn btn-ghost mt-2 w-fit" href={`/tournaments/${id}/desk`}>Сетка и счёт</Link>
        {when ? <div className="muted">{ruDate(when.slice(0, 10))}</div> : null}
        <div className="display text-4xl text-[var(--accent)] mt-2">
          {filled}/{capacity}
        </div>
        <div className="seg mt-3 flex-wrap">
          {STRATEGIES.map((item) => (
            <button key={item.id} data-on={strategy === item.id} onClick={() => setStrategy(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        {active ? (
          <div className="mt-4">
            <div className="text-xl font-semibold">
              {active.last_name} {active.first_name}
            </div>
            <div className="muted">{active.phone}</div>
            <div className="flex flex-wrap gap-2 mt-2">
              <span className="badge">{SEGMENT_LABEL[active.segment] ?? active.segment}</span>
              {active.ltv != null ? <span className="badge">LTV {formatMoney(active.ltv)}</span> : null}
              {active.avg_check != null ? <span className="badge">средний чек {formatMoney(active.avg_check)}</span> : null}
            </div>
            <div className="mt-2">{active.reason}</div>
            <div className="card p-3 mt-3 bg-[var(--bg-2)]">{active.script}</div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn btn-accent" onClick={() => outcome("booked")}>
                Записать на турнир
              </button>
              <button className="btn btn-ghost" onClick={() => outcome("callback")}>
                Перезвонить
              </button>
              <button className="btn btn-ghost" onClick={() => outcome("noanswer")}>
                Не ответил
              </button>
              <button className="btn btn-danger" onClick={() => outcome("reject")}>
                Отказ
              </button>
            </div>
          </div>
        ) : (
          <div className="muted mt-4">Очередь пуста</div>
        )}
      </div>
      <div className="card p-3 max-h-[75vh] overflow-auto">
        {candidates.map((c) => (
          <button
            key={c.id}
            data-client={c.id}
            data-phone={c.phone}
            className="w-full text-left p-3 rounded-xl mb-1"
            style={{ background: active?.id === c.id ? "color-mix(in srgb, var(--accent) 16%, transparent)" : "transparent" }}
            onClick={() => setActive(c)}
          >
            <div className="flex justify-between gap-2">
              <span>
                {c.last_name} {c.first_name}
              </span>
              <span className="display text-[var(--accent)]">{c.probability}%</span>
            </div>
            <div className="flex flex-wrap gap-1 mt-1">
              <span className="badge">{SEGMENT_LABEL[c.segment] ?? c.segment}</span>
              {c.ltv != null ? <span className="muted text-xs">LTV {formatMoney(c.ltv)} · чек {formatMoney(c.avg_check ?? 0)}</span> : null}
            </div>
            <div className="muted text-sm mt-1">{c.reason}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
