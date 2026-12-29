"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";

const SNIPPET = `Tilda → Настройки сайта → Формы → Webhook
POST /api/webhooks/site
Заголовок X-Flex-Signature: HMAC-SHA256 тела запроса.
Telegram: заголовок X-Telegram-Bot-Api-Secret-Token.

Свободные слоты для сайта: GET /api/v1/bookings?date=2026-12-29
Бронь с сайта: POST /api/v1/bookings`;

const PBX = [
  ["mango", "Mango Office"],
  ["zadarma", "Zadarma"],
  ["uis", "UIS"],
  ["novofon", "Новофон"],
  ["mts", "МТС"],
  ["beeline", "Билайн"],
] as const;

const PAY = [
  ["yookassa", "ЮKassa"],
  ["cloudpayments", "CloudPayments"],
  ["tbank", "Т-Банк"],
] as const;

export default function IntegrationsPage() {
  const [log, setLog] = useState("Симуляторы готовы. Заявка сразу появится во входящих на расписании.");
  const [pbx, setPbx] = useState("mango");
  const [pay, setPay] = useState("yookassa");

  useEffect(() => {
    setPbx(localStorage.getItem("fp-pbx-provider") || "mango");
    setPay(localStorage.getItem("fp-pay-provider") || "yookassa");
  }, []);

  function show(res: Record<string, unknown>) {
    if (res.mode === "tournament" || res.mode === "tournament-lead") {
      setLog(`Звонок попал в турнир «${String(res.tournamentName ?? res.tournamentId)}». Администратору осталось подтвердить.`);
      return;
    }
    if (res.mode === "court") {
      const hour = Math.floor(Number(res.startMin) / 60);
      const minute = String(Number(res.startMin) % 60).padStart(2, "0");
      const court = String(res.courtId).startsWith("line24")
        ? `Корт ${String(res.courtId).split("-")[1]}, 24-я линия`
        : `Корт ${String(res.courtId).split("-")[1]}, Комарова`;
      setLog(`АТС поставила бронь: ${court}, ${hour}:${minute}. Карточка ждёт подтверждения на расписании.`);
      return;
    }
    if (res.leadId) {
      setLog(`Заявка с сайта принята. Номер ${String(res.leadId)}. Откройте расписание — карточка уже во входящих.`);
      return;
    }
    setLog("Готово.");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Интеграции</div>
      <Hint id="integrations" text="Здесь выбирают АТС и кассу. Живые сервисы не вызываются: кнопки только показывают учебный статус." />
      <div className="card p-4">
        <div className="display text-xl mb-2">АТС</div>
        <div className="grid md:grid-cols-2 gap-2">
          {PBX.map(([id, label]) => (
            <button
              key={id}
              className={`btn ${pbx === id ? "btn-accent" : "btn-ghost"} justify-between`}
              onClick={() => {
                setPbx(id);
                localStorage.setItem("fp-pbx-provider", id);
              }}
            >
              <span>{label}</span>
              <span className="badge">Симулятор</span>
            </button>
          ))}
        </div>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Кассы</div>
        <div className="grid md:grid-cols-3 gap-2">
          {PAY.map(([id, label]) => (
            <button
              key={id}
              className={`btn ${pay === id ? "btn-accent" : "btn-ghost"} justify-between`}
              onClick={async () => {
                setPay(id);
                localStorage.setItem("fp-pay-provider", id);
                const stub = await api<{ message: string }>("/api/cash", {
                  method: "POST",
                  body: JSON.stringify({ action: "provider", provider: id, amount: 1000 }),
                });
                setLog(`${label}: ${stub.message}`);
              }}
            >
              <span>{label}</span>
              <span className="badge">Учебный</span>
            </button>
          ))}
        </div>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Ключ для сайта</div>
        <button
          className="btn btn-accent"
          onClick={async () => {
            const res = await api<{ token: string; note: string }>("/api/v1/keys", { method: "POST" });
            setLog(`${res.note} Ключ: ${res.token}`);
          }}
        >
          Создать ключ API
        </button>
        <p className="muted text-sm mt-2">В демо ключ учебный и никуда не отправляется.</p>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Сайт flexpadel.ru / Tilda</div>
        <pre className="text-sm whitespace-pre-wrap muted">{SNIPPET}</pre>
        <button
          className="btn btn-accent mt-3"
          onClick={async () => {
            const res = await api<Record<string, unknown>>("/api/integrations/simulate-site", { method: "POST" });
            show(res);
          }}
        >
          Симулировать заявку с сайта
        </button>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Симулятор АТС</div>
        <p className="muted mb-3">Звонок находит клиента в базе, подбирает свободный корт или турнир и ставит карточку подтверждения.</p>
        <div className="flex gap-2">
          <button
            className="btn btn-accent"
            onClick={async () => {
              const res = await api<Record<string, unknown>>("/api/integrations/simulate-ats", {
                method: "POST",
                body: JSON.stringify({ branchId: "komarova", time: "18:00" }),
              });
              show(res);
            }}
          >
            Звонок на пустой слот
          </button>
          <button
            className="btn btn-ghost"
            onClick={async () => {
              const res = await api<Record<string, unknown>>("/api/integrations/simulate-ats", {
                method: "POST",
                body: JSON.stringify({ phone: "+79031000021", tournamentId: "tn-sat-mix", branchId: "komarova" }),
              });
              show(res);
            }}
          >
            Звонок на турнир
          </button>
        </div>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Telegram-бот</div>
        <p className="muted mb-3">Симулятор самозаписи, отмены и регистрации на турнир. Живой Telegram не вызывается. Чертёж: docs/TELEGRAM_BOT.md.</p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-accent"
            onClick={async () => {
              const res = await api<{ reply?: string; error?: string }>("/api/integrations/simulate-telegram", {
                method: "POST",
                body: JSON.stringify({ action: "book" }),
              });
              setLog(res.reply || res.error || "Готово.");
            }}
          >
            Самозапись
          </button>
          <button
            className="btn btn-ghost"
            onClick={async () => {
              const mine = await api<{ bookings?: { id: string }[]; reply?: string }>("/api/integrations/simulate-telegram", {
                method: "POST",
                body: JSON.stringify({ action: "mine" }),
              });
              const bookingId = mine.bookings?.[0]?.id;
              if (!bookingId) {
                setLog(mine.reply || "Сначала нужна бронь на этот номер.");
                return;
              }
              const res = await api<{ reply?: string; error?: string }>("/api/integrations/simulate-telegram", {
                method: "POST",
                body: JSON.stringify({ action: "cancel", bookingId }),
              });
              setLog(res.reply || res.error || "Готово.");
            }}
          >
            Отмена записи
          </button>
          <button
            className="btn btn-ghost"
            onClick={async () => {
              const res = await api<{ reply?: string; error?: string }>("/api/integrations/simulate-telegram", {
                method: "POST",
                body: JSON.stringify({ action: "tournament" }),
              });
              setLog(res.reply || res.error || "Готово.");
            }}
          >
            Регистрация на турнир
          </button>
        </div>
      </div>
      <div className="card p-4">{log}</div>
    </div>
  );
}
