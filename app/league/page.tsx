"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { levelDelta, winnerFromScore } from "@/lib/league";
import { MATCH_LABEL } from "@/lib/recommendations";

const DIVISIONS = [
  ["bronze", "Бронза"],
  ["silver", "Серебро"],
  ["gold", "Золото"],
  ["elite", "Flex Elite"],
] as const;

type Player = {
  clientId: number;
  name: string;
  initials: string;
  level: number;
  division: string;
  points: number;
  matches: number;
  calibrated: boolean;
  trend: number;
  streak: number;
};
type Match = { id: string; score: string; status: string; a: string; b: string };
type League = {
  season: { name: string; round: string; progress: number };
  bounds: { bronzeMax: number; silverMax: number; goldMax: number };
  players: Player[];
  matches: Match[];
  flags: { kind: string; detail: string }[];
  pairs: { name: string; points: number }[];
};
type Hit = { id: number; last_name: string; first_name: string; phone: string };

function PlayerPick({ label, value, onPick }: { label: string; value: Player | null; onPick: (player: Player | null) => void }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  useEffect(() => {
    if (query.trim().length < 1) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      api<{ clients: Hit[] }>(`/api/search?q=${encodeURIComponent(query.trim())}`)
        .then((data) => setHits(data.clients))
        .catch(() => setHits([]));
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <label className="text-sm">
      {label}
      {value ? (
        <button type="button" className="mt-1 w-full rounded-xl border border-[var(--line)] p-2 text-left" onClick={() => onPick(null)}>
          {value.name} · {value.level.toFixed(2)}
        </button>
      ) : (
        <input className="mt-1 w-full rounded-xl border border-[var(--line)] bg-transparent p-2" placeholder="Имя или телефон" value={query} onChange={(event) => setQuery(event.target.value)} />
      )}
      {hits.length > 0 && !value ? (
        <div className="card mt-1 p-1">
          {hits.map((hit) => (
            <button
              key={hit.id}
              type="button"
              className="block w-full px-2 py-1 text-left"
                onClick={() => {
                const picked = {
                  clientId: hit.id,
                  name: `${hit.first_name} ${hit.last_name.slice(0, 1)}.`,
                  initials: `${hit.first_name.slice(0, 1)}${hit.last_name.slice(0, 1)}`,
                  level: 2.5,
                  division: "silver",
                  points: 0,
                  matches: 0,
                  calibrated: false,
                  trend: 0,
                  streak: 0,
                };
                onPick(picked);
                api<{ level: number; matches: number; division: string }>(`/api/league?clientId=${hit.id}`)
                  .then((row) => onPick({ ...picked, level: row.level, matches: row.matches, division: row.division }))
                  .catch(() => undefined);
                setQuery("");
                setHits([]);
              }}
            >
              {hit.first_name} {hit.last_name.slice(0, 1)}. · {hit.phone}
            </button>
          ))}
        </div>
      ) : null}
    </label>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" className="btn btn-ghost" onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <strong className="w-5 text-center">{value}</strong>
      <button type="button" className="btn btn-ghost" onClick={() => onChange(Math.min(7, value + 1))}>+</button>
    </span>
  );
}

export default function LeaguePage() {
  const [data, setData] = useState<League | null>(null);
  const [division, setDivision] = useState<string>("silver");
  const [sets, setSets] = useState([[6, 4], [6, 3]]);
  const [playerA, setPlayerA] = useState<Player | null>(null);
  const [playerB, setPlayerB] = useState<Player | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; player: Player } | null>(null);

  const load = () => api<League>("/api/league").then(setData);
  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  const rows = useMemo(
    () => (data?.players ?? []).filter((player) => player.division === division).sort((a, b) => b.points - a.points),
    [data, division],
  );
  const score = sets.map((set) => `${set[0]}-${set[1]}`).join(" ");
  const winner = winnerFromScore(score);
  const knownA = data?.players.find((player) => player.clientId === playerA?.clientId) ?? playerA;
  const knownB = data?.players.find((player) => player.clientId === playerB?.clientId) ?? playerB;
  const deltaA = knownA && knownB && winner ? levelDelta(knownA.level, knownB.level, winner === "a", knownA.matches) : null;
  const deltaB = knownA && knownB && winner ? levelDelta(knownB.level, knownA.level, winner === "b", knownB.matches) : null;

  if (!data) return <div className="p-4">Загружаем лигу…</div>;

  return (
    <div className="p-4 flex flex-col gap-4 page-in" onClick={() => setMenu(null)}>
      <Hint id="league" text="Лига хранит уровень игрока отдельно от очков сезона. Зелёные строки — зона повышения, красные — зона понижения. Спорный счёт закрывает администратор." />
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
        {DIVISIONS.map(([id, label]) => {
          const count = data.players.filter((player) => player.division === id).length;
          return (
            <button key={id} className={`btn ${division === id ? "btn-accent" : "btn-ghost"}`} onClick={() => setDivision(id)}>
              {label} · {count}
            </button>
          );
        })}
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
              <th>Серия</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((player, index) => {
              const zone = rows.length > 4 && index < 2 ? "zone-up" : rows.length > 4 && index >= rows.length - 2 ? "zone-down" : "";
              return (
                <tr
                  key={player.clientId}
                  className={`border-t border-[var(--line)] ${zone}`}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ x: event.clientX, y: event.clientY, player });
                  }}
                >
                  <td className="p-3">{index + 1}</td>
                  <td>
                    <Link href={`/clients/${player.clientId}`} className="inline-flex items-center gap-2">
                      <span className="avatar">{player.initials}</span>
                      {player.name}
                    </Link>
                  </td>
                  <td>
                    {player.level.toFixed(2)}
                    <span className={player.trend < 0 ? "trend-down" : "trend-up"}>{player.trend < 0 ? " ↓" : player.trend > 0 ? " ↑" : ""}</span>
                    {player.calibrated ? "" : " · калибровка"}
                  </td>
                  <td>{player.points}</td>
                  <td>{player.matches}</td>
                  <td>{player.streak > 1 ? `${player.streak} победы` : "—"}</td>
                </tr>
              );
            })}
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
        <div className="card p-4 flex flex-col gap-3">
          <div className="display text-xl">Внести результат</div>
          <PlayerPick label="Игрок A" value={knownA} onPick={setPlayerA} />
          <PlayerPick label="Игрок B" value={knownB} onPick={setPlayerB} />
          {sets.map((set, index) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <span className="muted w-12">Сет {index + 1}</span>
              <Stepper value={set[0]!} onChange={(value) => setSets((prev) => prev.map((row, rowIndex) => (rowIndex === index ? [value, row[1]!] : row)))} />
              <span>:</span>
              <Stepper value={set[1]!} onChange={(value) => setSets((prev) => prev.map((row, rowIndex) => (rowIndex === index ? [row[0]!, value] : row)))} />
            </div>
          ))}
          <div className="text-sm">
            {winner && deltaA != null && deltaB != null
              ? `После подтверждения: ${knownA?.name} ${deltaA > 0 ? "+" : ""}${deltaA.toFixed(2)}, ${knownB?.name} ${deltaB > 0 ? "+" : ""}${deltaB.toFixed(2)}`
              : "Счёт должен определить победителя."}
          </div>
          <button
            className="btn btn-accent"
            disabled={!knownA || !knownB || !winner}
            onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "result", playerA: knownA?.clientId, playerB: knownB?.clientId, score, winner }) }).then(() => {
              setPlayerA(null);
              setPlayerB(null);
              return load();
            })}
          >
            Отправить на подтверждение
          </button>
        </div>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Матчи на проверке</div>
        {data.matches.filter((match) => match.status !== "confirmed").map((match) => (
          <div key={match.id} className="py-2 border-b border-[var(--line)] flex flex-wrap gap-2 items-center justify-between">
            <span>{match.a} — {match.b} · {match.score} · {MATCH_LABEL[match.status] ?? match.status}</span>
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
        Границы сейчас: бронза до {data.bounds.bronzeMax}, серебро до {data.bounds.silverMax}, золото до {data.bounds.goldMax}.
      </div>
      {menu ? (
        <div className="card p-2 fixed z-50" style={{ left: menu.x, top: menu.y }}>
          <Link className="block px-3 py-2" href={`/clients/${menu.player.clientId}`}>Карточка игрока</Link>
          <button
            className="block px-3 py-2 text-left w-full"
            onClick={() => api("/api/league", { method: "POST", body: JSON.stringify({ action: "level", clientId: menu.player.clientId, level: menu.player.level }) }).then(load)}
          >
            Закрепить уровень {menu.player.level.toFixed(2)}
          </button>
        </div>
      ) : null}
    </div>
  );
}
