"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Hint } from "@/components/Hint";
import { api } from "@/lib/api";
import { dateOf, formatMoney, formatTime, ruDate } from "@/lib/time";
import { SEGMENT_LABEL, type Booking, type ClientRow } from "@/lib/types";

const DIVISION_LABEL: Record<string, string> = { bronze: "Бронза", silver: "Серебро", gold: "Золото", elite: "Flex Elite" };
const DAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const PAY: Record<string, string> = { paid: "оплачено", prepaid: "предоплата", debt: "долг", refund: "возврат" };

function ruDay(iso: string) {
  const date = dateOf(iso);
  return `${ruDate(date)} ${date.slice(0, 4)}`;
}

type Member = { id: string; kind: string; title: string; hours_left: number; balance: number; status: string };
type Tour = { id: string; name: string; start_at: string; status: string };

export default function ClientCardPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [client, setClient] = useState<(ClientRow & { tags?: string[]; deleted_at?: string | null }) | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [upcoming, setUpcoming] = useState<Booking[]>([]);
  const [memberships, setMemberships] = useState<Member[]>([]);
  const [tournaments, setTournaments] = useState<Tour[]>([]);
  const [notes, setNotes] = useState("");
  const [tag, setTag] = useState("");
  const [tgCode, setTgCode] = useState("");
  const [league, setLeague] = useState<{ level: number; division: string; points: number; badges: string[]; history: { at: string; level: number }[] } | null>(null);

  const load = () => {
    api<{ level: number; division: string; points: number; badges: string[]; history: { at: string; level: number }[] }>(`/api/league?clientId=${id}`)
      .then(setLeague)
      .catch(() => undefined);
    return api<{ client: ClientRow & { tags?: string[]; deleted_at?: string | null }; bookings: Booking[]; upcoming: Booking[]; memberships: Member[]; tournaments: Tour[] }>(
      `/api/clients/${id}`,
    ).then((r) => {
      setClient(r.client);
      setBookings(r.bookings);
      setUpcoming(r.upcoming ?? []);
      setMemberships(r.memberships ?? []);
      setTournaments(r.tournaments ?? []);
      setNotes(r.client.notes ?? "");
    });
  };

  useEffect(() => {
    load();
  }, [id]);

  if (!client) return <div className="muted">Загрузка карточки…</div>;
  const hours = memberships.filter((m) => m.kind === "hours").reduce((sum, m) => sum + Number(m.hours_left), 0);
  const deposit = memberships.filter((m) => m.kind === "deposit").reduce((sum, m) => sum + Number(m.balance), 0);
  const certificates = memberships.filter((m) => m.kind === "certificate");

  return (
    <div className="flex flex-col gap-4" data-client={client.id} data-phone={client.phone}>
      <button className="btn btn-ghost w-fit" onClick={() => router.push("/clients")}>
        К списку
      </button>
      <Hint id="client-card" text="Здесь баланс абонемента, депозит, сертификаты, ближайшие записи и история. Код Telegram действует 15 минут: клиент отправляет его боту и после этого видит только свои записи." />
      <div className="card p-5">
        <div className="display text-3xl">
          {client.last_name} {client.first_name}
        </div>
        <div className="muted">
          {client.phone} · {SEGMENT_LABEL[client.segment]} · уровень {Number(client.skill).toFixed(1)}
        </div>
        <div className="grid md:grid-cols-4 gap-3 mt-4">
          {client.ltv != null ? <Stat label="LTV" value={formatMoney(client.ltv)} /> : null}
          <Stat label="Визиты" value={String(client.visit_count)} />
          <Stat label="Часы на абонементе" value={String(hours)} />
          <Stat label="Депозит" value={formatMoney(deposit)} />
        </div>
        <div className="muted mt-3">
          Дни: {(client.favorite_weekdays ?? []).map((d) => DAYS[d]).join(", ")} · филиал{" "}
          {client.preferred_branch === "komarova" ? "Комарова" : "24-я линия"} · день рождения {client.birthday.split("-").reverse().join(".")}
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          {(client.tags ?? []).map((item) => (
            <span key={item} className="badge">{item}</span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button
            className="btn btn-ghost"
            type="button"
            onClick={async () => {
              const result = await api<{ code: string }>(`/api/clients/${id}/telegram-code`, { method: "POST" });
              setTgCode(result.code);
            }}
          >
            Код для Telegram
          </button>
          {tgCode ? <span>Код {tgCode} · 15 минут</span> : null}
        </div>
        <label className="flex flex-col gap-1 mt-4">
          Новая метка
          <div className="flex gap-2">
            <input className="field" value={tag} onChange={(e) => setTag(e.target.value)} />
            <button
              className="btn btn-ghost"
              onClick={async () => {
                if (!tag.trim()) return;
                const tags = [...(client.tags ?? []), tag.trim()];
                await api(`/api/clients/${id}`, { method: "PATCH", body: JSON.stringify({ tags }) });
                setTag("");
                await load();
              }}
            >
              Добавить
            </button>
          </div>
        </label>
        <label className="flex flex-col gap-1 mt-4">
          Заметка
          <textarea className="field min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <div className="flex gap-2 mt-3">
          <button className="btn btn-ghost" onClick={() => api(`/api/clients/${id}`, { method: "PATCH", body: JSON.stringify({ notes }) })}>
            Сохранить заметку
          </button>
          {client.deleted_at ? (
            <button
              className="btn btn-accent"
              type="button"
              onClick={async () => {
                await api(`/api/clients/${id}`, { method: "PATCH", body: JSON.stringify({ action: "restore" }) });
                await load();
              }}
            >
              Восстановить
            </button>
          ) : (
            <button
              className="btn btn-danger"
              type="button"
              onClick={async () => {
                const { confirmAction } = await import("@/lib/confirm");
                const ok = await confirmAction("Удалить клиента? Карточку можно вернуть кнопкой «Отменить».");
                if (!ok) return;
                await api(`/api/clients/${id}`, { method: "DELETE" });
                window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Клиент удалён" }));
                router.push("/clients");
              }}
            >
              Удалить
            </button>
          )}
          <button className="btn btn-accent" onClick={() => router.push("/")}>
            Быстрая запись
          </button>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-4">
          <div className="display text-xl mb-2">Абонементы и сертификаты</div>
          {memberships.length === 0 ? <div className="muted">Пакетов пока нет. Их продают в кассе.</div> : null}
          {memberships.map((m) => (
            <div key={m.id} className="py-2 border-b border-[var(--line)]">
              {m.title} · {m.kind === "hours" ? `${m.hours_left} ч` : formatMoney(m.balance)}
            </div>
          ))}
          {certificates.length === 0 ? null : <div className="muted text-sm mt-2">Сертификатов: {certificates.length}</div>}
        </div>
        <div className="card p-4">
          <div className="display text-xl mb-2">Ближайшие записи</div>
          {upcoming.length === 0 ? <div className="muted">Ближайших записей нет.</div> : null}
          {upcoming.map((b) => (
            <div key={b.id} className="py-2 border-b border-[var(--line)]">
              {ruDay(b.start_at)} · {formatTime(b.start_at)} · {b.title}
            </div>
          ))}
        </div>
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Лига</div>
        {league ? (
          <>
            <div>Уровень {league.level.toFixed(1)} · {DIVISION_LABEL[league.division] ?? league.division} · {league.points} очк.</div>
            <div className="flex flex-wrap gap-2 my-2">{league.badges.map((badge) => <span key={badge} className="badge">{badge}</span>)}</div>
            <svg viewBox="0 0 240 72" className="w-full h-20" role="img" aria-label="История уровня">
              <polyline fill="none" stroke="var(--accent)" strokeWidth="2.5" points={league.history.map((point, index) => `${(index / Math.max(1, league.history.length - 1)) * 220 + 10},${62 - (point.level / 7) * 50}`).join(" ")} />
              {league.history.map((point, index) => (
                <circle key={point.at} cx={(index / Math.max(1, league.history.length - 1)) * 220 + 10} cy={62 - (point.level / 7) * 50} r="3" fill="var(--accent-ink)" stroke="var(--accent)" />
              ))}
            </svg>
            <div className="muted text-sm">{league.history.map((point) => `${point.at}: ${point.level.toFixed(2)}`).join(" · ")}</div>
          </>
        ) : <div className="muted">Лига для этого клиента ещё не открыта.</div>}
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">Турниры</div>
        {tournaments.length === 0 ? <div className="muted">В турнирах пока не участвовал.</div> : null}
        {tournaments.map((t) => (
          <div key={t.id} className="py-2 border-b border-[var(--line)]">
            {t.name} · {ruDay(t.start_at)} · {t.status === "confirmed" ? "подтверждён" : t.status === "pending" ? "заявка" : t.status === "waitlist" ? "лист ожидания" : t.status}
          </div>
        ))}
      </div>
      <div className="card p-4">
        <div className="display text-xl mb-2">История визитов</div>
        {bookings.map((b) => (
          <div key={b.id} className="py-2 border-b border-[var(--line)]">
            {ruDay(b.start_at)} · {b.title} · {formatTime(b.start_at)} · {formatMoney(b.price)} · {PAY[b.payment_status] ?? b.payment_status}
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[var(--bg-2)] p-3">
      <div className="muted text-sm">{label}</div>
      <div className="display text-2xl">{value}</div>
    </div>
  );
}
