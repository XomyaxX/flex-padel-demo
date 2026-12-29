"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

type Row = { id: string; channel: string; template: string; body: string; status: string };
const CHANNEL: Record<string, string> = { telegram: "Telegram", sms: "SMS", whatsapp: "WhatsApp" };
const TEMPLATE: Record<string, string> = {
  confirm: "подтверждение",
  reminder: "напоминание",
  invite: "приглашение",
  freed: "свободный слот",
};

export default function NotifyPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [preview, setPreview] = useState("");
  const load = () => api<{ rows: Row[] }>("/api/notify").then((r) => setRows(r.rows));
  useEffect(() => {
    load().catch(() => undefined);
  }, []);
  const send = async (template: string, channel: string) => {
    const r = await api<{ body: string; note: string }>("/api/notify", {
      method: "POST",
      body: JSON.stringify({ template, channel, name: "Иван", recipient: "+79031000001" }),
    });
    setPreview(`${r.body} ${r.note}`);
    await load();
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Сообщения</div>
      <Hint id="notify" text="Выберите шаблон. Сообщение попадёт в журнал и покажется на экране. Telegram, SMS и WhatsApp здесь не отправляются наружу." />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-accent" onClick={() => send("confirm", "telegram")}>Подтверждение брони</button>
        <button className="btn btn-ghost" onClick={() => send("reminder", "sms")}>Напоминание за 3 часа</button>
        <button className="btn btn-ghost" onClick={() => send("invite", "whatsapp")}>Приглашение на турнир</button>
        <button className="btn btn-ghost" onClick={() => send("freed", "telegram")}>Слот из ожидания</button>
      </div>
      {preview ? <div className="card p-3">{preview}</div> : null}
      <div className="card overflow-hidden">
        {rows.length === 0 ? <div className="p-4 muted">Сообщений пока нет. Отправьте шаблон — он появится здесь.</div> : null}
        {rows.map((row) => (
          <div key={row.id} className="px-4 py-2 border-b border-[var(--line)]">
            {CHANNEL[row.channel] ?? row.channel} · {TEMPLATE[row.template] ?? row.template} · {row.body}
          </div>
        ))}
      </div>
    </div>
  );
}
