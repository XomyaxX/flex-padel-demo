"use client";

import { useEffect, useMemo, useState } from "react";
import { Hint } from "@/components/Hint";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { addDays, formatMoney, todayOmsk } from "@/lib/time";

type Slot = { startMin: number; endMin: number; freeCourts: number; price: number; courtName: string };

const BRANCHES = [
  { id: "komarova", name: "Комарова", address: "Омск, пр. Комарова, 13в" },
  { id: "line24", name: "24-я линия", address: "Омск, ул. 24-я линия, 59Е" },
];

function courtsLabel(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} корт`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} корта`;
  return `${n} кортов`;
}

export default function BookPage() {
  const today = todayOmsk();
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i)), [today]);
  const [step, setStep] = useState(1);
  const [branch, setBranch] = useState("komarova");
  const [date, setDate] = useState(today);
  const [duration, setDuration] = useState(60);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [address, setAddress] = useState(BRANCHES[0]!.address);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    fetch("/api/me")
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) setDemo(Boolean(data.demo));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (step < 2) return;
    setLoading(true);
    setError("");
    fetch(`/api/book-flow?branch=${branch}&date=${date}&duration=${duration}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Не удалось загрузить слоты");
        setSlots(data.slots ?? []);
        if (data.branch?.address) setAddress(data.branch.address);
        setSlot((cur) => (cur && (data.slots ?? []).some((item: Slot) => item.startMin === cur.startMin) ? cur : null));
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [branch, date, duration, step]);

  const place = BRANCHES.find((item) => item.id === branch) ?? BRANCHES[0]!;

  return (
    <main className="book-page">
      <div className="book-card">
        <div className="display text-3xl text-[var(--accent)]">FLEX PADEL</div>
        <p className="book-proto">Прототип записи. Это не живой сайт клуба и никуда снаружи не отправляется.</p>
        <Hint id="book-proto" text="Выберите время: корт назначится сам. Заявка попадёт в CRM, живой сайт клуба не вызывается." />
        {step === 1 ? (
          <>
            <h1 className="display text-2xl">Филиал</h1>
            {BRANCHES.map((item) => (
              <button
                key={item.id}
                className="btn btn-ghost"
                type="button"
                onClick={() => {
                  setBranch(item.id);
                  setAddress(item.address);
                  setStep(2);
                }}
              >
                <span>{item.name}</span>
                <span className="book-address">{item.address}</span>
              </button>
            ))}
          </>
        ) : null}
        {step === 2 ? (
          <>
            <h1 className="display text-2xl">Время</h1>
            <p className="book-address">{place.name} · {address}</p>
            <div className="book-days" role="listbox" aria-label="Дата">
              {days.map((day) => {
                const [, month, dateNum] = day.split("-");
                return (
                  <button
                    key={day}
                    type="button"
                    role="option"
                    aria-selected={date === day}
                    className={`book-day ${date === day ? "is-on" : ""}`}
                    onClick={() => setDate(day)}
                  >
                    <span>{dateNum}</span>
                    <span>{month}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2" role="group" aria-label="Длительность">
              {[60, 90, 120].map((mins) => (
                <button key={mins} type="button" className={`btn ${duration === mins ? "btn-accent" : "btn-ghost"}`} onClick={() => setDuration(mins)}>
                  {mins === 60 ? "1 ч" : mins === 90 ? "1,5 ч" : "2 ч"}
                </button>
              ))}
            </div>
            {loading ? <p className="muted">Смотрим свободные корты…</p> : null}
            {!loading && slots.length === 0 ? <p>На этот день свободного времени нет.</p> : null}
            <div className="book-slots">
              {slots.map((item) => (
                <button
                  key={item.startMin}
                  className={`book-chip ${slot?.startMin === item.startMin ? "is-on" : ""}`}
                  type="button"
                  onClick={() => setSlot(item)}
                >
                  <strong>{String(Math.floor(item.startMin / 60)).padStart(2, "0")}:00</strong>
                  <span>свободно {courtsLabel(item.freeCourts)}</span>
                  <span>{formatMoney(item.price)}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
        {step === 3 && slot ? (
          <>
            <h1 className="display text-2xl">Имя и телефон</h1>
            <p className="muted">
              {place.name} · {date.split("-").reverse().join(".")} · {String(Math.floor(slot.startMin / 60)).padStart(2, "0")}:00 · {duration === 90 ? "1,5 ч" : `${duration / 60} ч`}
            </p>
            <p className="book-address">{address}. Корт назначим сами.</p>
            <input className="field" placeholder="Имя" aria-label="Имя" value={name} onChange={(e) => setName(e.target.value)} />
            <input
              className="field"
              placeholder="+7"
              aria-label="Телефон"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").length >= 10 ? formatPhone(e.target.value) : e.target.value)}
            />
          </>
        ) : null}
        {done ? <p>{done}</p> : null}
        {error ? <p className="text-[var(--danger)]">{error}</p> : null}
      </div>
      {step === 2 && !done ? (
        <div className="book-cta">
          <button className="btn btn-accent" type="button" disabled={!slot} onClick={() => setStep(3)}>
            {slot ? `Дальше · ${String(Math.floor(slot.startMin / 60)).padStart(2, "0")}:00` : "Выберите время"}
          </button>
        </div>
      ) : null}
      {step === 3 && slot && !done ? (
        <div className="book-cta">
          <button
            className="btn btn-accent"
            type="button"
            disabled={demo}
            title={demo ? "Демо-режим: только просмотр" : undefined}
            onClick={async () => {
              if (demo) return;
              setError("");
              const res = await fetch("/api/book-flow", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  branchId: branch,
                  date,
                  startMin: slot.startMin,
                  duration,
                  name,
                  phone: normalizePhone(phone) || phone,
                }),
              });
              const data = await res.json();
              if (!res.ok) setError(data.error || "Не отправилось");
              else setDone("Заявка ушла в CRM. Администратор подтвердит слот.");
            }}
          >
            Оставить заявку
          </button>
        </div>
      ) : null}
    </main>
  );
}
