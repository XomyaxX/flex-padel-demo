"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

const DIVISIONS = [
  ["bronze", "Бронза"],
  ["silver", "Серебро"],
  ["gold", "Золото"],
  ["elite", "Flex Elite"],
] as const;

type Player = { clientId: number; name: string; level: number; division: string; points: number; matches: number; calibrated: boolean };
type Match = { id: string; score: string; status: string; a: string; b: string };
type League = {
  season: { name: string; round: string; progress: number };
  bounds: { bronzeMax: number; silverMax: number; goldMax: number };
  players: Player[];
  matches: Match[];
  flags: { kind: string; detail: string }[];
  pairs: { name: string; points: number }[];
};

export default function LeaguePage() {
  const [data, setData] = useState<League | null>(null);
  const [division, setDivision] = useState<string>("silver");
  const [score, setScore] = useState("6-4 6-3");
  const [playerA, setPlayerA] = useState("");
  const [playerB, setPlayerB] = useState("");
  const [menu, setMenu] = useState<{ x: number; y: number; player: Player } | null>(null);

  const load = () => api<League>("/api/league").then(setData);
  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  const rows = useMemo(() => (data?.players ?? []).filter((player) => player.division === division), [data, division]);

  if (!data) return <div className="p-4">Загружаем лигу…</div>;

  return (
    <div className="p-4 flex flex-col gap-4 page-in" onClick={() => setMenu(null)}>
      <Hint id="league" text="Лига хранит уровень игрока отдельно от очков сезона. Новичку нужно 10–15 матчей, чтобы уровень устоялся. Спорный счёт закрывает администратор." />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="display text-3xl">Лига</div>
          <div className="muted">{data.season.name} · раунд {data.season.round}</div>
        </div>
        <div className="flex gap-2">
          <Link className="btn btn-ghost" href="/recommendations">Очередь рекомендаций</Link>
          <button className="btn btn-accent" onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "promote" }) }).then(load)}>
            Закрыть раунд
          </button>
        </div>
      </div>
      <div className="h-2 rounded-full bg-[var(--bg-2)] overflow-hidden">
        <div className="h-full bg-[var(--accent)]" style={{ width: `${data.season.progress}%` }} />
      </div>
      <div className="flex flex-wrap gap-2">
        {DIVISIONS.map(([id, label]) => (
          <button key={id} className={`btn ${division === id ? "btn-accent" : "btn-ghost"}`} onClick={() => setDivision(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="card overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="muted text-left">
              <th className="p-3">#</th>
              <th>Игрок</th>
              <th>Уровень</th>
              <th>Очки</th>
              <th>Матчи</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((player, index) => (
              <tr
                key={player.clientId}
                className="border-t border-[var(--line)]"
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenu({ x: event.clientX, y: event.clientY, player });
                }}
              >
                <td className="p-3">{index + 1}</td>
                <td><Link href={`/clients/${player.clientId}`}>{player.name}</Link></td>
                <td>{player.level.toFixed(1)}{player.calibrated ? "" : " · калибровка"}</td>
                <td>{player.points}</td>
                <td>{player.matches}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-4">
          <div className="display text-xl mb-2">Пары</div>
          {(data.pairs ?? []).length === 0 ? <div className="muted">Парный зачёт появится после подтверждённых парных матчей.</div> : null}
          {(data.pairs ?? []).map((pair) => (
            <div key={pair.name} className="py-2 border-b border-[var(--line)]">{pair.name} · {pair.points}</div>
          ))}
        </div>
        <div className="card p-4 flex flex-col gap-2">
          <div className="display text-xl">Внести результат</div>
          <input className="rounded-xl border border-[var(--line)] bg-transparent p-2" placeholder="ID игрока A" value={playerA} onChange={(e) => setPlayerA(e.target.value)} />
          <input className="rounded-xl border border-[var(--line)] bg-transparent p-2" placeholder="ID игрока B" value={playerB} onChange={(e) => setPlayerB(e.target.value)} />
          <input className="rounded-xl border border-[var(--line)] bg-transparent p-2" value={score} onChange={(e) => setScore(e.target.value)} />
          <button
            className="btn btn-accent"
            onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "result", playerA: Number(playerA), playerB: Number(playerB), score, winner: "a" }) }).then(load)}
          >
            Отправить на подтверждение
          </button>
        </div>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Матчи на проверке</div>
        {data.matches.map((match) => (
          <div key={match.id} className="py-2 border-b border-[var(--line)] flex flex-wrap gap-2 items-center justify-between">
            <span>{match.a} — {match.b} · {match.score} · {match.status}</span>
            <span className="flex gap-2">
              <button className="btn btn-accent" onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "confirm", id: match.id }) }).then(load)}>Подтвердить</button>
              <button className="btn btn-ghost" onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "dispute", id: match.id }) }).then(load)}>Спор</button>
              <button className="btn btn-ghost" onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "resolve", id: match.id }) }).then(load)}>Решение админа</button>
            </span>
          </div>
        ))}
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Флаги</div>
        {data.flags.length === 0 ? <div className="muted">Подозрительных серий нет.</div> : null}
        {data.flags.map((flag) => <div key={flag.detail} className="py-1">{flag.detail}</div>)}
      </div>
      <div className="card p-4 text-sm muted">
        Границы сейчас: бронза до {data.bounds.bronzeMax}, серебро до {data.bounds.silverMax}, золото до {data.bounds.goldMax}. Их можно сменить запросом администратора.
      </div>
      {menu ? (
        <div className="card p-2 fixed z-50" style={{ left: menu.x, top: menu.y }}>
          <Link className="block px-3 py-2" href={`/clients/${menu.player.clientId}`}>Карточка игрока</Link>
          <button
            className="block px-3 py-2 text-left w-full"
            onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "level", clientId: menu.player.clientId, level: menu.player.level }) }).then(load)}
          >
            Закрепить уровень {menu.player.level.toFixed(1)}
          </button>
        </div>
      ) : null}
    </div>
  );
}
