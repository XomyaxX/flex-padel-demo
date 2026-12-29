"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Hint } from "@/components/Hint";
import { RuDateField } from "@/components/RuDateField";
import { api } from "@/lib/api";
import { dateOf, formatMoney, formatTime, ruDate } from "@/lib/time";

type Row = {
  id: string;
  name: string;
  branch_id: string;
  start_at: string;
  end_at: string;
  capacity: number;
  filled: number;
  skill_min: number;
  skill_max: number;
  status: string;
  format?: string;
  entry_fee: number;
};

const FORMATS = [
  ["americano", "Americano", "Пары меняются каждый круг, очки идут в личный зачёт."],
  ["mexicano", "Mexicano", "После круга сильные играют с сильными."],
  ["round", "Круговая", "Каждая пара играет с каждой."],
  ["olympic", "Олимпийка", "Проигравший выбывает, победитель идёт дальше."],
] as const;

export default function TournamentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [clash, setClash] = useState("");
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("18:00");
  const [hours, setHours] = useState(3);
  const [branch, setBranch] = useState("komarova");
  const [format, setFormat] = useState("americano");
  const [min, setMin] = useState(2.5);
  const [max, setMax] = useState(4.5);
  const [capacity, setCapacity] = useState(16);
  const [fee, setFee] = useState(1500);
  const [courts, setCourts] = useState<string[]>(["komarova-1", "komarova-2"]);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<null | {
    date: string;
    time: string;
    hours: number;
    skillMin: number;
    skillMax: number;
    predicted: number;
    capacity: number;
    opportunity: number;
    callList: { id: number; name: string; phone: string; probability: number; reason: string }[];
  }>(null);

  const load = () => api<{ rows: Row[] }>("/api/tournaments").then((r) => setRows(r.rows));
  useEffect(() => {
    load();
  }, []);

  const courtOptions = branch === "line24" ? [1, 2, 3, 4, 5, 6].map((n) => `line24-${n}`) : [1, 2, 3, 4, 5, 6].map((n) => `komarova-${n}`);
  const preview = useMemo(() => {
    if (!date || !time) return "Укажите дату и время — здесь появится, какие корты займёт турнир.";
    const [h, m] = time.split(":").map(Number);
    const start = (h ?? 0) * 60 + (m ?? 0);
    const end = start + hours * 60;
    const names = courts.map((id) => `корт ${id.split("-")[1]}`).join(", ");
    return `${date.split("-").reverse().join(".")} · ${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}–${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")} · ${names || "корты не выбраны"}`;
  }, [courts, date, hours, time]);

  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Турниры</div>
      <Hint id="tournaments" text="Заполните поля сверху вниз. Справа видно, какие корты турнир займёт на сетке. Если корт уже занят, создание покажет пересечение." />
      <div className="card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn btn-accent"
            type="button"
            disabled={suggesting}
            onClick={async () => {
              setSuggesting(true);
              setClash("");
              try {
                const data = await api<NonNullable<typeof suggestion>>(`/api/tournaments/suggest?branch=${branch}`);
                setSuggestion(data);
              } catch (error) {
                setClash(error instanceof Error ? error.message : "Не удалось подобрать дату");
              } finally {
                setSuggesting(false);
              }
            }}
          >
            Подобрать дату
          </button>
          <span className="muted text-sm">Смотрит привычные дни игроков и не ставит турнир на дорогие занятые часы.</span>
        </div>
        {suggestion ? (
          <div className="flex flex-col gap-2">
            <div className="font-semibold">
              {suggestion.date.split("-").reverse().join(".")} · {suggestion.time} · уровень {suggestion.skillMin}–{suggestion.skillMax}
            </div>
            <div>Прогноз заполнения {suggestion.predicted}/{suggestion.capacity}. Упущенная аренда около {formatMoney(suggestion.opportunity)}.</div>
            <button
              className="btn btn-ghost self-start"
              type="button"
              onClick={() => {
                setDate(suggestion.date);
                setTime(suggestion.time);
                setHours(suggestion.hours);
                setMin(suggestion.skillMin);
                setMax(suggestion.skillMax);
                setCapacity(suggestion.capacity);
                if (!name) setName(`Турнир ${suggestion.skillMin}–${suggestion.skillMax}`);
              }}
            >
              Подставить в форму
            </button>
            <div className="muted text-sm">Кого позвать, чтобы набрать 20</div>
            {suggestion.callList.map((person) => (
              <div key={person.id} className="flex justify-between gap-3 text-sm">
                <span>{person.name} · {person.phone}</span>
                <span className="muted">{person.reason}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <form
        className="card p-4 grid md:grid-cols-2 gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setClash("");
          if (!/^\d{2}:\d{2}$/.test(time) || !date) {
            setClash("Укажите дату и время в формате чч:мм.");
            return;
          }
          const [h, m] = time.split(":").map(Number);
          const startMin = (h ?? 18) * 60 + (m ?? 0);
          const endMin = startMin + hours * 60;
          const pad = (n: number) => String(n).padStart(2, "0");
          const startAt = `${date}T${pad(Math.floor(startMin / 60))}:${pad(startMin % 60)}:00+06:00`;
          const endH = Math.floor(endMin / 60);
          const endAt = `${date}T${pad(endH)}:${pad(endMin % 60)}:00+06:00`;
          const res = await fetch("/api/tournaments", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name,
              branchId: branch,
              startAt,
              endAt,
              capacity,
              skillMin: min,
              skillMax: max,
              courtIds: courts,
              entryFee: fee,
              format,
            }),
          });
          const payload = await res.json();
          if (!res.ok) {
            const lines = (payload.clashes ?? []).map((c: { courtId: string; title: string }) => `${c.courtId}: ${c.title}`);
            setClash([payload.error, ...lines, "Выберите другие корты или время."].filter(Boolean).join(" "));
            return;
          }
          await load();
        }}
      >
        <label className="flex flex-col gap-1">
          Название
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} required />
          <span className="muted text-xs">Так турнир будет называться на сетке и в обзвоне.</span>
        </label>
        <RuDateField label="Дата" helper="Формат дд.мм.гггг." value={date} onChange={setDate} />
        <label className="flex flex-col gap-1">
          Время начала
          <input
            className="field"
            inputMode="numeric"
            value={time}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
              setTime(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
            }}
          />
          <span className="muted text-xs">Часы клуба, Омск.</span>
        </label>
        <label className="flex flex-col gap-1">
          Длительность, часы
          <input className="field" type="number" min={1} max={6} value={hours} onChange={(e) => setHours(Number(e.target.value))} />
          <span className="muted text-xs">Корты резервируются на всё окно.</span>
        </label>
        <label className="flex flex-col gap-1">
          Филиал
          <select
            className="field"
            value={branch}
            onChange={(e) => {
              const next = e.target.value;
              setBranch(next);
              setCourts(next === "line24" ? ["line24-1", "line24-2"] : ["komarova-1", "komarova-2"]);
            }}
          >
            <option value="komarova">Комарова</option>
            <option value="line24">24-я линия</option>
          </select>
          <span className="muted text-xs">Корт должен быть свободен на это время.</span>
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend>Формат</legend>
          {FORMATS.map(([id, label, text]) => (
            <label key={id} className="flex gap-2 items-start">
              <input type="radio" name="format" checked={format === id} onChange={() => setFormat(id)} />
              <span>
                <b>{label}</b>
                <span className="muted text-xs block">{text}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1">
          Уровень от {min.toFixed(1)}
          <input type="range" min={1} max={7} step={0.5} value={min} onChange={(e) => setMin(Number(e.target.value))} />
        </label>
        <label className="flex flex-col gap-1">
          Уровень до {max.toFixed(1)}
          <input type="range" min={1} max={7} step={0.5} value={max} onChange={(e) => setMax(Number(e.target.value))} />
        </label>
        <label className="flex flex-col gap-1">
          Мест
          <input className="field" type="number" min={4} max={40} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
          <span className="muted text-xs">Сколько игроков можно подтвердить.</span>
        </label>
        <label className="flex flex-col gap-1">
          Взнос
          <input className="field" type="number" min={0} value={fee} onChange={(e) => setFee(Number(e.target.value))} />
          <span className="muted text-xs">Сумма с одного игрока.</span>
        </label>
        <fieldset className="md:col-span-2">
          <legend>Корты</legend>
          <div className="flex flex-wrap gap-2 mt-2">
            {courtOptions.map((id) => {
              const on = courts.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`btn ${on ? "btn-accent" : "btn-ghost"}`}
                  onClick={() => setCourts(on ? courts.filter((c) => c !== id) : [...courts, id])}
                >
                  Корт {id.split("-")[1]}
                </button>
              );
            })}
          </div>
          <div className="card p-3 mt-3">На сетке займёт: {preview}</div>
        </fieldset>
        <button className="btn btn-accent w-fit" type="submit">Создать турнир</button>
      </form>
      {clash ? <div className="card p-3">{clash}</div> : null}
      <div className="grid md:grid-cols-2 gap-3">
        {rows.map((t) => {
          const pct = t.capacity ? Math.round((Number(t.filled) / t.capacity) * 100) : 0;
          return (
            <Link key={t.id} href={`/tournaments/${t.id}`} className="card p-4">
              <div className="flex justify-between gap-2">
                <div className="display text-2xl">{t.name}</div>
                <span className="badge">{t.status === "open" ? "Набор" : t.status === "cancelled" ? "Отменён" : t.status}</span>
              </div>
              <div className="muted">
                {ruDate(dateOf(t.start_at))} · {formatTime(t.start_at)} · {t.branch_id === "komarova" ? "Комарова" : "24-я линия"} · {formatMoney(t.entry_fee)}
              </div>
              <div className="tour-fill mt-3" style={{ width: "100%" }}>
                <span style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-2">{t.filled}/{t.capacity}</div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
