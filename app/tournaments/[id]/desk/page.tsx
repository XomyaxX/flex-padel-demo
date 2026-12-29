"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

type Match = { id: string; round_no: number; court_id: string | null; side_a: string; side_b: string; score_a: number | null; score_b: number | null; status: string };
type Standing = { name: string; played: number; wins: number; points: number };
type Player = { client_id: number; last_name: string; first_name: string; status: string; payment_status: string };

export default function TournamentDeskPage() {
  const { id } = useParams<{ id: string }>();
  const [matches, setMatches] = useState<Match[]>([]);
  const [table, setTable] = useState<Standing[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const detail = await api<{ players: Player[] }>(`/api/tournaments/${id}`);
    const draw = await api<{ matches: Match[]; standings: Standing[] }>(`/api/tournaments/${id}/draw`);
    setPlayers(detail.players);
    setMatches(draw.matches);
    setTable(draw.standings);
  }

  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [id]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="display text-3xl">Сетка и счёт</div>
        <Link className="btn btn-ghost" href={`/tournaments/${id}/results`}>Результаты</Link>
      </div>
      <Hint id="tn-desk" text="Сначала нажмите «Собрать пары». Пары ставятся на свободные корты. Счёт вводите прямо с телефона: два числа и «Сохранить»." />
      {error ? <div className="text-[var(--danger)]">{error}</div> : null}
      <button
        className="btn btn-accent w-fit"
        onClick={async () => {
          setError("");
          try {
            await api(`/api/tournaments/${id}/draw`, { method: "POST" });
            await load();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Ошибка");
          }
        }}
      >
        Собрать пары
      </button>
      <div className="grid gap-3">
        {matches.map((match) => (
          <form
            key={match.id}
            className="card p-3 flex flex-wrap items-center gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              await api(`/api/tournaments/${id}/score`, {
                method: "POST",
                body: JSON.stringify({ matchId: match.id, scoreA: Number(form.get("a")), scoreB: Number(form.get("b")) }),
              });
              await load();
            }}
          >
            <div className="flex-1 min-w-[180px]">
              <div className="font-semibold">{match.side_a} — {match.side_b}</div>
              <div className="muted text-sm">круг {match.round_no} · {match.court_id}</div>
            </div>
            <input className="field w-16" name="a" type="number" min={0} defaultValue={match.score_a ?? 0} />
            <input className="field w-16" name="b" type="number" min={0} defaultValue={match.score_b ?? 0} />
            <button className="btn btn-accent" type="submit">Сохранить</button>
          </form>
        ))}
      </div>
      <div className="card p-4">
        <div className="font-semibold mb-2">Таблица</div>
        {table.map((row, i) => (
          <div key={row.name} className="flex justify-between py-1 border-b border-[var(--line)]">
            <span>{i + 1}. {row.name}</span>
            <span>{row.wins} побед · {row.points}</span>
          </div>
        ))}
      </div>
      <div className="card p-4">
        <div className="font-semibold mb-2">Оплата взноса</div>
        {players.map((p) => (
          <div key={p.client_id} className="flex justify-between gap-2 py-1">
            <span>{p.last_name} {p.first_name} · {p.status === "waitlist" ? "лист ожидания" : p.status === "pending" ? "заявка" : p.status === "confirmed" ? "подтверждён" : p.status}</span>
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await api(`/api/tournaments/${id}/call`, { method: "POST", body: JSON.stringify({ clientId: p.client_id, outcome: "paid" }) });
                await load();
              }}
            >
              {p.payment_status === "paid" ? "Оплачено" : "Отметить оплату"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
