"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

type Standing = { name: string; played: number; wins: number; points: number };

export default function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Standing[]>([]);
  useEffect(() => {
    api<{ tournament: { name: string } }>(`/api/tournaments/${id}`).then((r) => setName(r.tournament.name));
    api<{ standings: Standing[] }>(`/api/tournaments/${id}/draw`).then((r) => setRows(r.standings));
  }, [id]);
  return (
    <div className="flex flex-col gap-4">
      <Hint id="tn-results" text="Эту страницу можно распечатать или отправить ссылку. Места считаются по победам, при равенстве — по очкам." />
      <div className="flex gap-2">
        <button className="btn btn-accent" onClick={() => window.print()}>Печать</button>
        <button className="btn btn-ghost" onClick={() => navigator.clipboard.writeText(window.location.href)}>Скопировать ссылку</button>
      </div>
      <div className="card p-5">
        <div className="display text-3xl">{name || "Результаты"}</div>
        {rows.map((row, i) => (
          <div key={row.name} className="flex justify-between py-2 border-b border-[var(--line)]">
            <span>{i + 1}. {row.name}</span>
            <span>{row.wins} / {row.points}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
