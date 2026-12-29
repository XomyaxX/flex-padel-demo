"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

const ROLES = [
  ["manager", "Управляющий"],
  ["admin", "Администратор"],
  ["trainer", "Тренер"],
  ["observer", "Наблюдатель"],
] as const;

type Row = { email: string; role: string; display_name: string };

export default function AccessPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number][0]>("admin");
  const [error, setError] = useState("");
  const [demoOpen, setDemoOpen] = useState(true);
  const [realClients, setRealClients] = useState(false);
  const [owner, setOwner] = useState(false);

  const load = () => api<{ rows: Row[]; demoOpen: boolean; realClients: boolean }>("/api/access").then((r) => {
    setRows(r.rows);
    setDemoOpen(r.demoOpen);
    setRealClients(r.realClients);
  }).catch((e: Error) => setError(e.message));
  useEffect(() => {
    load();
    api<{ role: string }>("/api/me").then((me) => setOwner(me.role === "owner")).catch(() => undefined);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Сотрудники → доступ</div>
      <Hint id="access" text="Владелец один. Добавьте почту сотрудника и роль: управляющий видит кассу, администратор — нет, тренер работает со своими занятиями. Наблюдатель видит всё и ничего не меняет." />
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold">Открытый демо-просмотр: {demoOpen ? "вкл" : "выкл"}</div>
          <div className="muted text-sm">
            {realClients
              ? "В базе есть клиенты не из демо. Без входа видны только демо-клиенты, запись и выгрузки закрыты."
              : "Без входа можно смотреть только демо-данные. Запись и выгрузки закрыты."}
          </div>
        </div>
        {owner ? <button
          className={`btn ${demoOpen ? "btn-accent" : "btn-ghost"}`}
          type="button"
          onClick={async () => {
            setError("");
            try {
              await api("/api/access", { method: "POST", body: JSON.stringify({ demoOpen: !demoOpen }) });
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Не сохранилось");
            }
          }}
        >
          {demoOpen ? "Выключить" : "Включить"}
        </button> : null}
      </div>
      <button
        className="btn btn-ghost self-start"
        type="button"
        onClick={() => {
          setEmail("observer@example.com");
          setName("Наблюдатель");
          setRole("observer");
        }}
      >
        Подставить наблюдателя
      </button>
      {error ? <div className="text-[var(--danger)]">{error}</div> : null}
      <form
        className="card p-4 flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            await api("/api/access", { method: "POST", body: JSON.stringify({ email, displayName: name, role }) });
            setEmail("");
            setName("");
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Не сохранилось");
          }
        }}
      >
        <label className="flex flex-col gap-1">
          Почта
          <input className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
          <span className="muted text-xs">Та же почта, с которой сотрудник входит в приложение.</span>
        </label>
        <label className="flex flex-col gap-1">
          Имя
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          Роль
          <select className="field" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
          {ROLES.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
          </select>
        </label>
        <button className="btn btn-accent" type="submit">Назначить</button>
      </form>
      <div className="card overflow-hidden">
        {rows.map((row) => (
          <div key={row.email} className="px-4 py-3 border-b border-[var(--line)] flex justify-between gap-3">
            <div>
              <div className="font-semibold">{row.display_name || row.email}</div>
              <div className="muted text-sm">{row.email}</div>
            </div>
            <div>{row.role === "owner" ? "Владелец" : row.role === "manager" ? "Управляющий" : row.role === "admin" ? "Администратор" : row.role === "observer" ? "Наблюдатель" : "Тренер"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
