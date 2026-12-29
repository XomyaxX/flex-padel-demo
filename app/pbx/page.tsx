"use client";

import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { ruDate, slotLabel } from "@/lib/time";

const PROVIDER: Record<string, string> = {
  mango: "Mango Office",
  zadarma: "Zadarma",
  uis: "UIS",
  novofon: "Новофон",
  mts: "МТС",
  beeline: "Билайн",
};
const OUTCOME: Record<string, string> = { incoming: "входящий", callback: "перезвонить", booked: "записан", note: "заметка" };

type Popup = {
  callId: string;
  client: { id: number; last_name: string; first_name: string; phone: string } | null;
  slots: { courtId: string; courtName: string; startMin: number; endMin: number }[];
  tournaments: { id: string; name: string; probability: number }[];
  branchId: string;
  date: string;
};

export default function PbxPage() {
  const [calls, setCalls] = useState<{ id: string; provider: string; phone: string; outcome: string; created_at?: string; client_name?: string | null }[]>([]);
  const [queue, setQueue] = useState<{ id: string | number; last_name: string; first_name: string; phone: string; kind: string; title: string }[]>([]);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [note, setNote] = useState("");

  const load = () => api<{ calls: typeof calls; queue: typeof queue }>("/api/pbx").then((r) => { setCalls(r.calls); setQueue(r.queue); });
  useEffect(() => { load().catch(() => undefined); }, []);
  useEffect(() => {
    if (!popup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopup(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popup]);

  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Звонки</div>
      <Hint id="pbx" text="Журнал и очередь на сегодня слева. Кнопка «Симулировать входящий» открывает карточку клиента, три свободных слота и подходящие турниры." />
      <button
        className="btn btn-accent w-fit"
        onClick={async () => {
          const provider = localStorage.getItem("fp-pbx-provider") || "mango";
          const result = await api<Popup>("/api/pbx", { method: "POST", body: JSON.stringify({ provider, payload: { from: "+79031000001" } }) });
          setPopup(result);
          await load();
        }}
      >
        Симулировать входящий
      </button>
      {note ? <div className="card p-3">{note}</div> : null}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-4">
          <div className="display text-xl mb-2">Журнал</div>
          {calls.length === 0 ? <div className="muted">Звонков пока нет. Нажмите «Симулировать входящий».</div> : null}
          {calls.map((call) => (
            <div key={call.id} className="py-2 border-b border-[var(--line)]">{call.client_name ? `${call.client_name} · ` : ""}{call.phone} · {PROVIDER[call.provider] ?? call.provider} · {OUTCOME[call.outcome] ?? call.outcome}</div>
          ))}
        </div>
        <div className="card p-4">
          <div className="display text-xl mb-2">Очередь на сегодня</div>
          {queue.map((row) => (
            <div key={`${row.kind}-${row.id}`} className="py-2 border-b border-[var(--line)]">
              {row.last_name} {row.first_name} · {row.kind === "waitlist" ? "ожидание" : "турнир"} · {row.title}
            </div>
          ))}
        </div>
      </div>
      {popup ? (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={() => setPopup(null)}>
          <div className="card modal-pop p-5 w-[min(520px,100%)] flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between gap-3">
              <div className="display text-2xl">Входящий звонок</div>
              <button className="btn btn-ghost" onClick={() => setPopup(null)}>Закрыть</button>
            </div>
            <div className="display text-2xl">{popup.client ? `${popup.client.last_name} ${popup.client.first_name}` : "Новый номер"}</div>
            <div className="muted">{popup.client?.phone ?? "Клиент не найден"}</div>
            <div className="font-semibold">Свободные слоты</div>
            {popup.slots.map((slot) => (
              <button
                key={`${slot.courtId}-${slot.startMin}`}
                className="btn btn-ghost justify-between"
                onClick={async () => {
                  await api("/api/bookings", {
                    method: "POST",
                    body: JSON.stringify({
                      courtId: slot.courtId,
                      branchId: popup.branchId,
                      date: popup.date,
                      startMin: slot.startMin,
                      endMin: slot.endMin,
                      clientId: popup.client?.id ?? null,
                      title: "Запись со звонка",
                    }),
                  });
                  setNote(`Записан ${slot.courtName}, ${slotLabel(slot.startMin)}`);
                  setPopup(null);
                }}
              >
                <span>{ruDate(popup.date)} · {slot.courtName} · {slotLabel(slot.startMin)}</span>
                <span>Записать</span>
              </button>
            ))}
            <div className="font-semibold">Турниры</div>
            {popup.tournaments.map((t) => (
              <div key={t.id}>{t.name} · вероятность {t.probability}%</div>
            ))}
            <button className="btn btn-ghost w-fit" onClick={() => setNote("Звонок в учебном режиме, набор не выполняется")}>Позвонить в ответ</button>
            <button
              className="btn btn-accent w-fit"
              onClick={async () => {
                await api("/api/pbx", { method: "PATCH", body: JSON.stringify({ callId: popup.callId, clientId: popup.client?.id, tournamentId: popup.tournaments[0]?.id, outcome: "callback" }) });
                setNote("Исход записан в очередь обзвона");
                setPopup(null);
                await load();
              }}
            >
              Записать исход
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
