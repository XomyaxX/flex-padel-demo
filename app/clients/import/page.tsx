"use client";

import { useState } from "react";
import { Hint } from "@/components/Hint";

type Report = {
  total: number;
  create: number;
  merge: number;
  visits: number;
  duplicates: number;
  invalid: number;
  created?: number;
  merged?: number;
  importedVisits?: number;
};

export default function ImportPage() {
  const [source, setSource] = useState("yclients");
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function send(mode: "preview" | "commit") {
    if (!file) return;
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("source", source);
    body.set("mode", mode);
    const res = await fetch("/api/import", { method: "POST", body });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Не удалось прочитать файл");
      return;
    }
    setMapping(data.mapping ?? {});
    setReport(data.report);
    setDone(mode === "commit");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Импорт клиентов</div>
      <Hint id="import" text="Сначала загрузите файл и нажмите «Проверить». Если цифры верные, нажмите «Импортировать». Телефоны сами приводятся к +7, повторы не создают второго клиента." />
      <div className="card p-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          Источник файла
          <select className="field" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="yclients">Выгрузка YCLIENTS</option>
            <option value="1c">Выгрузка 1С:Фитнес</option>
            <option value="visits">История визитов</option>
          </select>
          <span className="muted text-xs">Колонки находятся сами по заголовкам.</span>
        </label>
        <label className="flex flex-col gap-1">
          Файл
          <input className="field" type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <span className="muted text-xs">CSV или XLSX.</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost" onClick={() => send("preview")}>Проверить</button>
          <button className="btn btn-accent" onClick={() => send("commit")}>Импортировать</button>
        </div>
        <div className="muted text-sm">Примеры лежат в папке samples: yclients-clients.csv, 1c-fitness-clients.csv, yclients-visits.csv.</div>
      </div>
      {error ? <div className="text-[var(--danger)]">{error}</div> : null}
      {Object.keys(mapping).length ? (
        <div className="card p-4">
          <div className="font-semibold mb-2">Колонки нашлись сами</div>
          {Object.entries(mapping).map(([field, header]) => (
            <div key={field} className="muted text-sm">{field} → {header}</div>
          ))}
        </div>
      ) : null}
      {report ? (
        <div className="card p-4 grid md:grid-cols-3 gap-3">
          <div>Строк: {report.total}</div>
          <div>Новых: {done ? report.created : report.create}</div>
          <div>Объединить: {done ? report.merged : report.merge}</div>
          <div>Повторы в файле: {report.duplicates}</div>
          <div>Без телефона: {report.invalid}</div>
          <div>Визиты: {done ? report.importedVisits : report.visits}</div>
        </div>
      ) : null}
    </div>
  );
}
