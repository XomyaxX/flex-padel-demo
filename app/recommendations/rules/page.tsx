"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

type Rule = { type: string; label: string; autoApprove: boolean; weeklyCap: number };

export default function RulesPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [quiet, setQuiet] = useState("");
  const [llm, setLlm] = useState<{ configured: boolean; model: string; fallback: string; lastError: string } | null>(null);

  const load = () => api<{ rules: Rule[]; quiet: string }>("/api/recommendation-rules").then((data) => {
    setRules(data.rules);
    setQuiet(data.quiet);
  });

  useEffect(() => {
    load().catch(() => undefined);
    api<{ configured: boolean; model: string; fallback: string; lastError: string }>("/api/llm").then(setLlm).catch(() => undefined);
  }, []);

  return (
    <div className="p-4 flex flex-col gap-4 page-in">
      <Hint id="rec-rules" text="Для каждого типа можно включить автоподтверждение. Лимит считает отправки одному клиенту за неделю. Тихие часы клуба: 22:00–09:00 по Омску." />
      <div className="display text-3xl">Правила рекомендаций</div>
      <div className="muted">Тихие часы: {quiet}. Рекламные типы требуют согласия на рассылку.</div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Модель для текстов</div>
        <div>{llm?.configured ? `Подключена, модель ${llm.model}` : "Ключ не задан, работают шаблоны"}</div>
        <div className="muted text-sm">{llm?.lastError || llm?.fallback}</div>
      </div>
      {rules.map((rule) => (
        <div key={rule.type} className="card p-3 flex flex-wrap items-center gap-3 justify-between">
          <div>{rule.label}</div>
          <label className="flex gap-2 items-center text-sm">
            <input
              type="checkbox"
              checked={rule.autoApprove}
              onChange={(event) => api("/api/recommendation-rules", { method: "PATCH", body: JSON.stringify({ type: rule.type, autoApprove: event.target.checked, weeklyCap: rule.weeklyCap }) }).then(load)}
            />
            Авто
          </label>
          <label className="flex gap-2 items-center text-sm">
            В неделю
            <input
              className="w-16 rounded-lg border border-[var(--line)] bg-transparent p-1"
              type="number"
              value={rule.weeklyCap}
              onChange={(event) => api("/api/recommendation-rules", { method: "PATCH", body: JSON.stringify({ type: rule.type, autoApprove: rule.autoApprove, weeklyCap: Number(event.target.value) }) }).then(load)}
            />
          </label>
        </div>
      ))}
    </div>
  );
}
