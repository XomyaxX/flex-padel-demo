"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

const ACTION: Record<string, string> = {
  create: "Создание",
  update: "Изменение",
  move: "Перенос",
  extend: "Продление",
  pay: "Оплата",
  inventory: "Инвентарь",
  delete: "Удаление",
  restore: "Восстановление",
  cancel: "Отмена",
  undo: "Отмена действия",
};
const ENTITY: Record<string, string> = {
  booking: "бронь",
  payment: "оплата",
  access: "доступ",
};

type Row = {
  id: number;
  actor_email: string;
  actor_role: string;
  entity: string;
  entity_id: string;
  action: string;
  created_at: string;
};

export default function AuditPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ rows: Row[] }>("/api/audit").then((r) => setRows(r.rows)).catch((e: Error) => setError(e.message));
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Журнал изменений</div>
      <Hint id="audit" text="Здесь видно, кто и когда менял бронь или оплату. Если ошиблись только что, нажмите «Отменить» во всплывающем сообщении." />
      {error ? <div className="text-[var(--danger)]">{error}</div> : null}
      <div className="card overflow-hidden">
        {rows.map((row) => (
          <div key={row.id} className="px-4 py-3 border-b border-[var(--line)]">
            <div className="font-semibold">{ACTION[row.action] ?? row.action} · {ENTITY[row.entity] ?? row.entity} {row.entity_id}</div>
            <div className="muted text-sm">{row.actor_email} · {new Date(row.created_at).toLocaleString("ru-RU")}</div>
          </div>
        ))}
        {!rows.length && !error ? <div className="p-4 muted">Пока нет записей. Измените бронь — она появится здесь.</div> : null}
      </div>
    </div>
  );
}
