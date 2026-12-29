"use client";

import { Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { confirmAction } from "@/lib/confirm";
import { quote } from "@/lib/pricing";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { addDays, formatMoney, omskParts, slotLabel, todayOmsk } from "@/lib/time";
import type { Booking, Court } from "@/lib/types";
import { useScheduleDrag } from "@/components/useScheduleDrag";

const START = 7 * 60;
const END = 24 * 60;
const ROW = 54;

function discountChip(booking: Booking, date: string) {
  if (booking.membership_id) return "Абонемент";
  if (!booking.client_birthday || booking.client_birthday.slice(5) !== date.slice(5)) return "";
  const start = omskParts(new Date(booking.start_at));
  const end = omskParts(new Date(booking.end_at));
  const startMin = start.hour * 60 + start.minute;
  let endMin = end.hour * 60 + end.minute;
  if (endMin === 0) endMin = 24 * 60;
  const base = {
    date,
    startMin,
    endMin,
    courts: 1,
    trainingKind: (booking.training_kind as "light" | "personal" | "split" | null) ?? null,
    type: booking.type,
  };
  const plain = quote(base).total;
  const discounted = quote({ ...base, birthday: true }).total;
  return booking.price === discounted && discounted < plain ? "−25% ДР" : "";
}

type Trainer = { id: string; name: string; branch_scope: string };

function payLabel(status: string) {
  if (status === "paid") return "оплачено";
  if (status === "prepaid") return "предоплата";
  if (status === "refund") return "возврат";
  return "долг";
}

function minutesSafe(booking?: Booking) {
  if (!booking) return START;
  const start = omskParts(new Date(booking.start_at));
  return start.hour * 60 + start.minute;
}

function shortName(name?: string | null) {
  if (!name) return "";
  return name.split(" ")[0] ?? name;
}

function shortType(b: Booking) {
  if (b.type === "tournament") return b.tournament_capacity ? `${b.tournament_filled}/${b.tournament_capacity}` : "Турнир";
  if (b.type === "training") return "Трен.";
  if (b.type === "corporate") return "Корп.";
  if (b.type === "lead") return "Заявка";
  return "Аренда";
}

const FORMAT_LABEL: Record<string, string> = {
  americano: "Americano",
  mexicano: "Mexicano",
  round: "Круговая",
  olympic: "Олимпийка",
};

export function ScheduleBoard({ initial }: { initial?: { date: string; branch: string; bookings: Booking[]; courts: Court[] } | null }) {
  const router = useRouter();
  const [date, setDate] = useState(initial?.date ?? todayOmsk());
  const [branch, setBranch] = useState(initial?.branch ?? "komarova");
  const [step, setStep] = useState<30 | 60>(30);
  const [courts, setCourts] = useState<Court[]>(() =>
    initial?.courts?.length
      ? initial.courts
      : [1, 2, 3, 4, 5, 6].map((n) => ({ id: `komarova-${n}`, branch_id: "komarova", name: `Корт ${n}`, sort_order: n })),
  );
  const [bookings, setBookings] = useState<Booking[]>(initial?.bookings ?? []);
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [tip, setTip] = useState(true);
  const [nowMin, setNowMin] = useState(() => {
    const p = omskParts();
    return p.hour * 60 + p.minute;
  });
  const [draft, setDraft] = useState<null | {
    courtId: string;
    branchId: string;
    startMin: number;
    type: string;
  }>(null);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [clientQ, setClientQ] = useState("");
  const [clientHits, setClientHits] = useState<{ id: number; last_name: string; first_name: string; phone: string; birthday?: string }[]>([]);
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [paint, setPaint] = useState<null | { courtId: string; branchId: string; startMin: number; endMin: number }>(null);
  const [trainerId, setTrainerId] = useState("");
  const [trainingKind, setTrainingKind] = useState("light");
  const [duration, setDuration] = useState(60);
  const [racket, setRacket] = useState(false);
  const [balls, setBalls] = useState(false);
  const [payNow, setPayNow] = useState(false);
  const [editTour, setEditTour] = useState<null | { id: string; startMin: number; endMin: number; courtIds: string[] }>(null);
  const [loaded, setLoaded] = useState(Boolean(initial?.bookings));
  const gridScroll = useRef<HTMLDivElement>(null);
  const [focusCell, setFocusCell] = useState({ court: 0, row: 0 });

  const load = useCallback(async () => {
    const data = await api<{ bookings: Booking[]; courts: Court[] }>(
      `/api/schedule?date=${date}&branch=${branch}`,
    );
    setBookings(data.bookings);
    setCourts(data.courts);
    setLoaded(true);
  }, [date, branch]);
  const drag = useScheduleDrag({
    date,
    courts,
    bookings,
    gridScroll,
    setBookings,
    load,
    enabled: true,
  });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("date");
    if (q) setDate(q);
  }, []);

  const skipFirstLoad = useRef(Boolean(initial?.bookings));
  useEffect(() => {
    const retry = () => load().catch(() => undefined);
    window.addEventListener("fp-retry", retry);
    if (skipFirstLoad.current) {
      skipFirstLoad.current = false;
      return () => window.removeEventListener("fp-retry", retry);
    }
    setLoaded(false);
    load().catch((e) => window.dispatchEvent(new CustomEvent("fp-toast", {
      detail: { text: e instanceof Error && e.message === "Нет сети" ? "Нет сети. Можно повторить." : e.message, undo: false, retry: true },
    })));
    return () => window.removeEventListener("fp-retry", retry);
  }, [load]);

  useEffect(() => {
    if (!gridScroll.current) return;
    const tournaments = bookings.filter((b) => b.type === "tournament");
    let target = START;
    if (tournaments.length) {
      target = Math.min(
        ...tournaments.map((b) => {
          const p = omskParts(new Date(b.start_at));
          return p.hour * 60 + p.minute;
        }),
      );
    } else {
      const now = omskParts();
      target = now.hour * 60 + now.minute;
    }
    const nextTop = Math.max(0, ((target - START) / 30) * ROW - 8);
    if (gridScroll.current.dataset.scrolled !== "1") {
      gridScroll.current.scrollTop = nextTop;
      gridScroll.current.dataset.scrolled = "1";
    }
  }, [bookings, date, branch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (drag.preview) return;
        setDraft(null);
        setSelected(null);
      }
      if (e.key === "Delete" && selected && !(e.target as HTMLElement).closest("input, textarea")) {
        window.dispatchEvent(new CustomEvent("fp-cancel", { detail: { bookingId: selected.id } }));
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, drag.preview]);

  useEffect(() => {
    api<{ trainers: Trainer[] }>("/api/meta").then((m) => setTrainers(m.trainers)).catch(() => undefined);
    if (localStorage.getItem("fp-hint-schedule") === "1") setTip(false);
  }, []);

  useEffect(() => {
    const refresh = () => load();
    const tick = () => {
      const p = omskParts();
      setNowMin(p.hour * 60 + p.minute);
    };
    const onBook = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setDraft({
        courtId: d.courtId,
        branchId: d.branchId,
        startMin: d.startMin,
        type: d.type ?? "rental",
      });
    };
    const onQuick = () => {
      const court = courts[0];
      if (!court) return;
      setDraft({ courtId: court.id, branchId: court.branch_id, startMin: 18 * 60, type: "rental" });
    };
    const onBranch = () => setBranch((b) => (b === "komarova" ? "line24" : b === "line24" ? "all" : "komarova"));
    const onPay = async (e: Event) => {
      const id = (e as CustomEvent).detail.bookingId;
      await api(`/api/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ action: "pay" }) });
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Оплата отмечена" }));
      load();
    };
    const onExtend = async (e: Event) => {
      const id = (e as CustomEvent).detail.bookingId;
      try {
        await api(`/api/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ action: "extend" }) });
        window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Бронь продлена на час" }));
        load();
      } catch (err) {
        window.dispatchEvent(new CustomEvent("fp-toast", { detail: err instanceof Error ? err.message : "Ошибка" }));
      }
    };
    const onCancel = async (e: Event) => {
      const detail = (e as CustomEvent).detail as { bookingId?: string; tournamentId?: string };
      const booking = bookings.find((x) => x.id === detail.bookingId);
      const tournamentId = detail.tournamentId ?? booking?.tournament_id;
      const ok = await confirmAction(tournamentId ? "Отменить турнир и освободить корты?" : "Отменить эту бронь?");
      if (!ok) return;
      if (tournamentId) {
        const res = await api<{ freed: number; offers: { clientId: number }[] }>(`/api/tournaments/${tournamentId}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "cancel" }),
        });
        const offer = res.offers[0] ? ` Слот предложен клиенту ${res.offers[0].clientId}.` : "";
        window.dispatchEvent(new CustomEvent("fp-toast", { detail: `Турнир отменён, корты свободны.${offer}` }));
        load();
        return;
      }
      const res = await api<{ policy: { message: string } }>(`/api/bookings/${detail.bookingId}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "cancel" }),
      });
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: res.policy.message }));
      load();
    };
    const onEditTour = (e: Event) => {
      const id = (e as CustomEvent).detail.tournamentId as string;
      const group = bookings.filter((b) => b.tournament_id === id);
      if (!group[0]) return;
      const start = omskParts(new Date(group[0].start_at));
      const end = omskParts(new Date(group[0].end_at));
      setEditTour({
        id,
        startMin: start.hour * 60 + start.minute,
        endMin: end.hour === 0 && end.minute === 0 ? 24 * 60 : end.hour * 60 + end.minute,
        courtIds: group.map((b) => b.court_id),
      });
    };
    const onInv = async (e: Event) => {
      const id = (e as CustomEvent).detail.bookingId;
      await api(`/api/bookings/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "inventory", inventory: { rackets: 2, balls3: 1 } }),
      });
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Добавлены 2 ракетки и мячи" }));
      load();
    };
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent).detail.bookingId;
      const b = bookings.find((x) => x.id === id);
      if (b) setSelected(b);
    };
    window.addEventListener("fp-refresh", refresh);
    window.addEventListener("fp-book", onBook);
    window.addEventListener("fp-quick", onQuick);
    window.addEventListener("fp-branch", onBranch);
    window.addEventListener("fp-pay", onPay);
    window.addEventListener("fp-extend", onExtend);
    window.addEventListener("fp-cancel", onCancel);
    window.addEventListener("fp-edit-tournament", onEditTour);
    window.addEventListener("fp-inventory", onInv);
    window.addEventListener("fp-open-booking", onOpen);
    const t = window.setInterval(tick, 30000);
    return () => {
      window.removeEventListener("fp-refresh", refresh);
      window.removeEventListener("fp-book", onBook);
      window.removeEventListener("fp-quick", onQuick);
      window.removeEventListener("fp-branch", onBranch);
      window.removeEventListener("fp-pay", onPay);
      window.removeEventListener("fp-extend", onExtend);
      window.removeEventListener("fp-cancel", onCancel);
      window.removeEventListener("fp-edit-tournament", onEditTour);
      window.removeEventListener("fp-inventory", onInv);
      window.removeEventListener("fp-open-booking", onOpen);
      window.clearInterval(t);
    };
  }, [bookings, courts, load]);

  useEffect(() => {
    if (clientQ.trim().length < 1) {
      setClientHits([]);
      return;
    }
    const t = window.setTimeout(() => {
      api<{ rows: typeof clientHits }>(`/api/clients?q=${encodeURIComponent(clientQ)}&limit=8`).then((r) => {
        setClientHits(r.rows);
        const phone = normalizePhone(clientQ);
        const exact = phone ? r.rows.find((c) => normalizePhone(c.phone) === phone) : null;
        if (exact) setClientId(exact.id);
      });
    }, 120);
    return () => window.clearTimeout(t);
  }, [clientQ]);

  useEffect(() => {
    const up = () => {
      setPaint((cur) => {
        if (!cur) return null;
        const startMin = Math.min(cur.startMin, cur.endMin - step);
        const endMin = Math.max(cur.endMin, cur.startMin + step);
        setDuration(endMin - startMin > step ? endMin - startMin : 60);
        setDraft({ courtId: cur.courtId, branchId: cur.branchId, startMin, type: "rental" });
        return null;
      });
    };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, [step]);

  const rows = useMemo(() => {
    const list: number[] = [];
    for (let m = START; m < END; m += step) list.push(m);
    return list;
  }, [step]);
  const rowH = ROW * (step / 30);

  const moveFocus = (courtDelta: number, rowDelta: number) => {
    setFocusCell((cur) => {
      const court = Math.max(0, Math.min(Math.max(courts.length - 1, 0), cur.court + courtDelta));
      const row = Math.max(0, Math.min(Math.max(rows.length - 1, 0), cur.row + rowDelta));
      const courtId = courts[court]?.id;
      const start = rows[row];
      requestAnimationFrame(() => {
        gridScroll.current?.querySelector<HTMLButtonElement>(`[data-slot][data-court="${courtId}"][data-start="${start}"]`)?.focus();
      });
      return { court, row };
    });
  };

  const selectedClient = clientHits.find((c) => c.id === clientId);
  const birthdayToday = Boolean(selectedClient?.birthday && selectedClient.birthday.slice(5) === date.slice(5));
  const price = draft
    ? quote({
        date,
        startMin: draft.startMin,
        endMin: draft.startMin + duration,
        courts: 1,
        birthday: birthdayToday,
        trainingKind: draft.type === "training" ? (trainingKind as "light" | "personal" | "split") : null,
        type: draft.type,
        inventory: {
          rackets: racket ? 1 : 0,
          balls3: balls ? 1 : 0,
        },
      })
    : null;

  async function saveDraft() {
    if (!draft) return;
    try {
      const created = await api<{ membership?: { title: string; hours: number } | null }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          courtId: draft.courtId,
          branchId: draft.branchId,
          date,
          startMin: draft.startMin,
          endMin: draft.startMin + duration,
          type: draft.type,
          clientId,
          phone: clientId ? undefined : normalizePhone(clientQ) || undefined,
          clientName: clientId ? undefined : clientName,
          trainerId: draft.type === "training" ? trainerId || trainers[0]?.id : null,
          trainingKind: draft.type === "training" ? trainingKind : null,
          inventory: { rackets: racket ? 1 : 0, balls3: balls ? 1 : 0 },
          paymentStatus: payNow ? "paid" : "debt",
          title:
            draft.type === "training"
              ? trainingKind === "light"
                ? "Лёгкий старт"
                : trainingKind === "split"
                  ? "Сплит"
                  : "Персональная"
              : draft.type === "corporate"
                ? "Корпоратив"
                : "Частная аренда",
        }),
      });
      setDraft(null);
      setClientId(null);
      setClientName("");
      setClientQ("");
      setRacket(false);
      setBalls(false);
      setPayNow(false);
      window.dispatchEvent(new CustomEvent("fp-toast", {
        detail: created.membership
          ? `Корт записан. Списано ${created.membership.hours} ч с «${created.membership.title}»`
          : "Корт записан",
      }));
      load();
    } catch (e) {
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: e instanceof Error ? e.message : "Ошибка" }));
    }
  }

  const today = todayOmsk();
  const showNow = date === today && nowMin >= START && nowMin <= END;
  const dayStats = useMemo(() => {
    const capacityMin = Math.max(1, courts.length * (END - START));
    let bookedMin = 0;
    let revenue = 0;
    for (const b of bookings) {
      if (b.status === "cancelled") continue;
      const s = omskParts(new Date(b.start_at));
      const e = omskParts(new Date(b.end_at));
      const start = s.hour * 60 + s.minute;
      const end = e.hour === 0 && e.minute === 0 ? 24 * 60 : e.hour * 60 + e.minute;
      bookedMin += Math.max(0, Math.min(END, end) - Math.max(START, start));
      revenue += b.price;
    }
    const freeHours = Math.max(0, (capacityMin - bookedMin) / 60);
    return {
      occupancy: Math.round((bookedMin / capacityMin) * 100),
      freeHours,
      revenue,
    };
  }, [bookings, courts.length]);

  return (
    <div className="schedule-board flex flex-col gap-2">
        {tip ? (
          <div className="schedule-tip">
            <span>Клик по пустой клетке открывает бронь. Карточку можно перетащить на другой слот. Заявки с сайта — в плане дня и в шапке.</span>
            <button
              className="btn btn-ghost hint-ok"
              type="button"
              data-view="1"
              onClick={() => {
                localStorage.setItem("fp-hint-schedule", "1");
                setTip(false);
              }}
            >
              Понятно
            </button>
          </div>
        ) : null}
        <div className="schedule-toolbar">
        <div className="schedule-title">
          <div className="display text-2xl">Расписание</div>
          <div className="muted text-xs schedule-stats">{dayStats.occupancy}% · {formatMoney(dayStats.revenue)}</div>
        </div>
        <div className="seg schedule-branch">
          {[
            ["komarova", "Комарова"],
            ["line24", "24-я линия"],
            ["all", "Все 12"],
          ].map(([id, label]) => (
            <button key={id} data-view="1" data-on={branch === id} onClick={() => setBranch(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="schedule-date">
          <button className="btn btn-ghost" data-view="1" type="button" aria-label="Предыдущий день" onClick={() => setDate(addDays(date, -1))}>‹</button>
          <button className="btn btn-ghost" data-view="1" type="button" onClick={() => setDate(today)}>Сегодня</button>
          <button className="btn btn-ghost" data-view="1" type="button" aria-label="Следующий день" onClick={() => setDate(addDays(date, 1))}>›</button>
          <label className="schedule-date-pick">
            <span>{date.split("-").reverse().join(".")}</span>
            <input type="date" aria-label="Дата расписания" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <select className="field schedule-step" aria-label="Шаг сетки" value={step} onChange={(e) => setStep(Number(e.target.value) === 60 ? 60 : 30)}>
          <option value={30}>30 мин</option>
          <option value={60}>60 мин</option>
        </select>
        <button className="btn btn-accent" onClick={() => window.dispatchEvent(new Event("fp-quick"))}>
          Быстрая бронь
        </button>
      </div>

      {!loaded ? <div className="schedule-skeleton" aria-hidden /> : null}
      {loaded && bookings.length === 0 ? (
        <div className="schedule-empty">На этот день броней нет. Клик по пустой клетке открывает запись.</div>
      ) : null}
      <div
        ref={gridScroll}
        className="card overflow-auto flex-1 relative schedule-grid"
        role="grid"
        aria-label="Сетка расписания"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); moveFocus(1, 0); }
          else if (e.key === "ArrowLeft") { e.preventDefault(); moveFocus(-1, 0); }
          else if (e.key === "ArrowDown") { e.preventDefault(); moveFocus(0, 1); }
          else if (e.key === "ArrowUp") { e.preventDefault(); moveFocus(0, -1); }
          else if (e.key === "Enter" || e.key === " ") {
            const court = courts[focusCell.court];
            const startMin = rows[focusCell.row];
            if (!court || startMin == null) return;
            e.preventDefault();
            setDuration(60);
            setDraft({ courtId: court.id, branchId: court.branch_id, startMin, type: "rental" });
          }
        }}
      >
        <div style={{ width: branch === "all" ? `calc(var(--time-col) + ${Math.max(courts.length, 12)} * var(--court-min))` : "100%", minWidth: "100%" }}>
          <div className="sticky top-0 z-10 bg-[var(--surface)]">
            {branch === "all" ? (
              <div className="grid schedule-cols" style={{ gridTemplateColumns: `var(--time-col) repeat(${courts.length}, minmax(var(--court-min), 1fr))` }}>
                <div className="schedule-time" />
                <div className="schedule-branch-head" style={{ gridColumn: "span 6" }}>Комарова</div>
                <div className="schedule-branch-head" style={{ gridColumn: "span 6" }}>24-я линия</div>
              </div>
            ) : null}
            <div className="grid schedule-cols" style={{ gridTemplateColumns: `var(--time-col) repeat(${courts.length}, minmax(var(--court-min), 1fr))` }}>
            <div className="border-b border-[var(--line)] p-2 muted time-head schedule-time">Время</div>
            {courts.map((c) => (
              <div key={c.id} className="border-b border-l border-[var(--line)] p-2">
                <div className="font-semibold whitespace-nowrap">{c.name}</div>
                <div className="muted text-xs court-branch whitespace-nowrap">{c.branch_id === "komarova" ? "Комарова" : "24-я линия"}</div>
              </div>
            ))}
            </div>
          </div>
          <div className="relative" style={{ height: rows.length * ROW * (step / 30) }}>
            <div className="grid absolute inset-0 schedule-cols" style={{ gridTemplateColumns: `var(--time-col) repeat(${courts.length}, minmax(var(--court-min), 1fr))` }}>
              {rows.map((min) => (
                <Fragment key={min}>
                  <div className="border-b border-[var(--line)] px-2 muted text-xs schedule-time" style={{ height: rowH }}>
                    {slotLabel(min)}
                  </div>
                  {courts.map((court, courtIndex) => (
                    <button
                      key={court.id}
                      data-slot="1"
                      data-court={court.id}
                      data-branch={court.branch_id}
                      data-start={min}
                      tabIndex={focusCell.court === courtIndex && rows[focusCell.row] === min ? 0 : -1}
                      aria-label={`${court.name}, ${slotLabel(min)}`}
                      className="border-b border-l border-[var(--line)] hover:bg-[var(--surface-2)]"
                      onFocus={() => setFocusCell({ court: courtIndex, row: rows.indexOf(min) })}
                      style={{
                        height: rowH,
                        background: paint && paint.courtId === court.id && min >= Math.min(paint.startMin, paint.endMin - step) && min < Math.max(paint.endMin, paint.startMin + step)
                          ? "color-mix(in srgb, var(--accent) 18%, transparent)"
                          : undefined,
                      }}
                      onMouseDown={() => setPaint({ courtId: court.id, branchId: court.branch_id, startMin: min, endMin: min + step })}
                      onMouseEnter={() => setPaint((cur) => (cur && cur.courtId === court.id ? { ...cur, endMin: Math.max(cur.startMin + step, min + step) } : cur))}
                      onMouseUp={() => {
                        setPaint((cur) => {
                          if (!cur) return null;
                          const startMin = Math.min(cur.startMin, cur.endMin - step);
                          const endMin = Math.max(cur.endMin, cur.startMin + step);
                          setDuration(endMin - startMin > step ? endMin - startMin : 60);
                          setDraft({ courtId: cur.courtId, branchId: cur.branchId, startMin, type: "rental" });
                          return null;
                        });
                      }}
                    />
                  ))}
                </Fragment>
              ))}
            </div>
            {bookings.filter((b) => b.type !== "tournament").map((b) => {
              const courtIndex = courts.findIndex((c) => c.id === b.court_id);
              if (courtIndex < 0) return null;
              const s = omskParts(new Date(b.start_at));
              const e = omskParts(new Date(b.end_at));
              const start = s.hour * 60 + s.minute;
              const end = e.hour === 0 && e.minute === 0 ? 24 * 60 : e.hour * 60 + e.minute;
              const top = ((start - START) / 30) * ROW + 2;
              const height = Math.max(ROW - 4, ((end - start) / 30) * ROW - 4);
              const colW = `calc((100% - var(--time-col)) / ${courts.length})`;
              return (
                <button
                  key={b.id}
                  data-view="1"
                  data-booking={b.id}
                  onPointerDown={(event) => drag.begin(event, b, "move")}
                  onDragStart={(event) => event.preventDefault()}
                  onClick={() => {
                    if (drag.consumeClick()) return;
                    setSelected(b);
                  }}
                  aria-label={`${b.client_name || b.title}, ${slotLabel(start)}`}
                  title={b.client_name || b.title}
                  className={`booking-card absolute text-left slot-${b.type}${drag.preview?.id === b.id ? " is-lifted" : ""}`}
                  style={{
                    top,
                    height: drag.preview?.id === b.id && drag.preview.mode === "resize" ? Math.max(ROW - 4, ((drag.preview.endMin - drag.preview.startMin) / 30) * ROW - 4) : height,
                    left: `calc(var(--time-col) + ${courtIndex} * ${colW} + 4px)`,
                    width: `calc(${colW} - 8px)`,
                  }}
                >
                  <span className="booking-bar" aria-hidden />
                  <span className="booking-body">
                    <span className="booking-top">
                      <span>
                        {slotLabel(start)}–{slotLabel(end)}
                      </span>
                      <span>{formatMoney(b.price)}</span>
                    </span>
                    {discountChip(b, date) ? <span className="badge">{discountChip(b, date)}</span> : null}
                    <span className="booking-sub">
                      <span className="truncate" title={b.client_name || b.trainer_name || b.title}>{shortName(b.client_name) || b.trainer_name || b.title}</span>
                      <span>{shortType(b)}</span>
                    </span>
                  </span>
                  <span
                    className="booking-resize"
                    aria-label="Изменить длительность"
                    onPointerDown={(event) => drag.begin(event, b, "resize")}
                  />
                </button>
              );
            })}
            {[...new Set(bookings.filter((b) => b.type === "tournament" && b.tournament_id).map((b) => b.tournament_id))].map((tournamentId) => {
              const group = bookings.filter((b) => b.tournament_id === tournamentId);
              const indexes = group.map((b) => courts.findIndex((c) => c.id === b.court_id)).filter((i) => i >= 0).sort((a, b) => a - b);
              if (!indexes.length || !group[0]) return null;
              const first = group[0];
              const s = omskParts(new Date(first.start_at));
              const e = omskParts(new Date(first.end_at));
              const start = s.hour * 60 + s.minute;
              const end = e.hour === 0 && e.minute === 0 ? 24 * 60 : e.hour * 60 + e.minute;
              const top = ((start - START) / 30) * ROW + 2;
              const height = Math.max(ROW - 4, ((end - start) / 30) * ROW - 4);
              const colW = `calc((100% - var(--time-col)) / ${courts.length})`;
              const span = indexes[indexes.length - 1]! - indexes[0]! + 1;
              const filled = first.tournament_filled ?? 0;
              const capacity = first.tournament_capacity ?? 0;
              return (
                <button
                  key={tournamentId}
                  data-view="1"
                  data-booking={first.id}
                  data-tournament={tournamentId}
                  onPointerDown={(event) => drag.begin(event, first, "move")}
                  onDragStart={(event) => event.preventDefault()}
                  onClick={() => {
                    if (drag.consumeClick()) return;
                    router.push(`/tournaments/${tournamentId}`);
                  }}
                  aria-label={`${first.tournament_name || first.title}, ${slotLabel(start)}`}
                  className={`booking-card booking-tournament absolute text-left slot-tournament${drag.preview?.id === first.id ? " is-lifted" : ""}`}
                  style={{
                    top,
                    height,
                    left: `calc(var(--time-col) + ${indexes[0]} * ${colW} + 4px)`,
                    width: `calc(${span} * ${colW} - 8px)`,
                  }}
                >
                  <span className="booking-body">
                    <span className="tour-title">
                      <Trophy size={18} strokeWidth={1.8} />
                      <span>{first.tournament_name || first.title}</span>
                    </span>
                    <span className="tour-meta">{FORMAT_LABEL[first.tournament_format ?? ""] ?? "Турнир"} · {slotLabel(start)}–{slotLabel(end)}</span>
                    <span className="tour-count">{filled}/{capacity}</span>
                    <span className="tour-fill" aria-hidden>
                      <span style={{ width: `${capacity ? Math.min(100, Math.round((filled / capacity) * 100)) : 0}%` }} />
                    </span>
                  </span>
                  <span
                        className="tour-resize"
                        aria-label="Изменить длительность"
                        onPointerDown={(ev) => drag.begin(ev, first, "resize")}
                      />
                </button>
              );
            })}
            {!loaded
              ? [0, 1, 2, 3].map((n) => (
                  <div
                    key={`skel-${n}`}
                    className="schedule-skel-card"
                    style={{
                      top: 80 + n * 120,
                      height: 100,
                      left: `calc(var(--time-col) + ${n % Math.max(courts.length, 1)} * ((100% - var(--time-col)) / ${Math.max(courts.length, 1)}) + 4px)`,
                      width: `calc((100% - var(--time-col)) / ${Math.max(courts.length, 1)} - 8px)`,
                    }}
                  />
                ))
              : null}
            {drag.preview ? (
              <>
                <div
                  className="booking-ghost"
                  style={{
                    top: ((minutesSafe(bookings.find((b) => b.id === drag.preview!.id)) - START) / 30) * ROW + 2,
                    height: drag.preview.originHeight,
                    left: `calc(var(--time-col) + ${Math.max(0, courts.findIndex((c) => c.id === bookings.find((b) => b.id === drag.preview!.id)?.court_id))} * ((100% - var(--time-col)) / ${courts.length}) + 4px)`,
                    width: `calc((100% - var(--time-col)) / ${courts.length} - 8px)`,
                  }}
                />
                <div
                  className={`drop-slot${drag.preview.valid ? "" : " is-bad"}`}
                  style={{
                    top: ((drag.preview.startMin - START) / 30) * ROW + 2,
                    height: Math.max(ROW - 4, ((drag.preview.endMin - drag.preview.startMin) / 30) * ROW - 4),
                    left: `calc(var(--time-col) + ${Math.max(0, courts.findIndex((c) => c.id === drag.preview!.courtId))} * ((100% - var(--time-col)) / ${courts.length}) + 4px)`,
                    width: `calc((100% - var(--time-col)) / ${courts.length} - 8px)`,
                  }}
                />
                <div
                  className={`drop-chip${drag.preview.valid ? "" : " is-bad"}`}
                  style={{
                    top: ((drag.preview.startMin - START) / 30) * ROW + 2,
                    left: `calc(var(--time-col) + ${Math.max(0, courts.findIndex((c) => c.id === drag.preview!.courtId))} * ((100% - var(--time-col)) / ${courts.length}) + 4px)`,
                  }}
                >
                  {drag.preview.label}
                  {drag.preview.priceDelta ? ` · ${drag.preview.priceDelta > 0 ? "+" : ""}${formatMoney(drag.preview.priceDelta)}` : ""}
                  {!drag.preview.valid ? ` · ${drag.preview.reason}` : ""}
                </div>
              </>
            ) : null}
            {showNow ? (
              <div className="now-line" style={{ top: ((nowMin - START) / step) * ROW * (step / 30) }} />
            ) : null}
          </div>
        </div>
      </div>

      {editTour ? (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={() => setEditTour(null)}>
          <form
            className="card modal-pop p-5 w-[min(480px,100%)] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/api/tournaments/${editTour.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({
                    startAt: new Date(`${date}T${slotLabel(editTour.startMin)}:00+06:00`).toISOString(),
                    endAt: new Date(`${date}T${slotLabel(editTour.endMin)}:00+06:00`).toISOString(),
                    courtIds: editTour.courtIds,
                  }),
                });
                window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Корты и время турнира обновлены" }));
                setEditTour(null);
                load();
              } catch (err) {
                window.dispatchEvent(new CustomEvent("fp-toast", { detail: err instanceof Error ? err.message : "Конфликт" }));
              }
            }}
          >
            <div className="display text-2xl">Корты и время турнира</div>
            <label className="flex flex-col gap-1">
              Начало
              <input className="field" type="time" value={slotLabel(editTour.startMin)} onChange={(e) => {
                const [h, m] = e.target.value.split(":").map(Number);
                setEditTour({ ...editTour, startMin: (h ?? 0) * 60 + (m ?? 0) });
              }} />
            </label>
            <label className="flex flex-col gap-1">
              Конец
              <input className="field" type="time" value={slotLabel(editTour.endMin === 24 * 60 ? 0 : editTour.endMin)} onChange={(e) => {
                const [h, m] = e.target.value.split(":").map(Number);
                const mins = (h ?? 0) * 60 + (m ?? 0);
                setEditTour({ ...editTour, endMin: mins === 0 ? 24 * 60 : mins });
              }} />
            </label>
            <div className="flex flex-wrap gap-2">
              {courts.map((court) => {
                const on = editTour.courtIds.includes(court.id);
                return (
                  <button
                    key={court.id}
                    type="button"
                    className={`btn ${on ? "btn-accent" : "btn-ghost"}`}
                    onClick={() => setEditTour({
                      ...editTour,
                      courtIds: on ? editTour.courtIds.filter((id) => id !== court.id) : [...editTour.courtIds, court.id],
                    })}
                  >
                    {court.name}
                  </button>
                );
              })}
            </div>
            <button className="btn btn-accent" type="submit">Сохранить</button>
          </form>
        </div>
      ) : null}

      {draft ? (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setDraft(null)}
          onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
        >
          <div className="card modal-pop p-5 w-[min(480px,100%)]" onClick={(e) => e.stopPropagation()}>
            <div className="display text-2xl mb-1">Новая запись</div>
            <div className="muted mb-3">
              {slotLabel(draft.startMin)}–{slotLabel(draft.startMin + duration)} · {courts.find((c) => c.id === draft.courtId)?.name ?? "Корт"}
            </div>
            <div className="flex gap-2 mb-3">
              {["rental", "training", "corporate"].map((t) => (
                <button key={t} className={`btn ${draft.type === t ? "btn-accent" : "btn-ghost"}`} onClick={() => setDraft({ ...draft, type: t })}>
                  {t === "rental" ? "Аренда" : t === "training" ? "Тренировка" : "Корпоратив"}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1 mb-2">
              Телефон
              <input
                className="field"
                autoFocus
                inputMode="tel"
                value={clientQ}
                onChange={(e) => {
                  const raw = e.target.value;
                  const digits = raw.replace(/\D/g, "");
                  setClientId(null);
                  setClientQ(digits.length >= 10 ? formatPhone(raw) : raw.startsWith("+") || digits ? `+7 ${digits.replace(/^[78]/, "")}` : raw);
                }}
              />
              <span className="muted text-xs">Сначала телефон. Если клиента нет, появится имя.</span>
            </label>
            {normalizePhone(clientQ) && !clientId && clientHits.length === 0 ? (
              <label className="flex flex-col gap-1 mb-2">
                Имя нового клиента
                <input className="field" value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </label>
            ) : null}
            <div className="max-h-28 overflow-auto mb-2">
              {clientQ.trim() && clientHits.length === 0 && !normalizePhone(clientQ) ? (
                <div className="muted text-sm px-2 py-1">Клиенты не найдены.</div>
              ) : null}
              {clientHits.map((c) => (
                <button
                  key={c.id}
                  className="w-full text-left px-2 py-1 rounded-lg"
                  style={{ background: clientId === c.id ? "color-mix(in srgb, var(--accent) 20%, transparent)" : "transparent" }}
                  onClick={() => {
                    setClientId(c.id);
                    setClientQ(`${c.last_name} ${c.first_name}`);
                  }}
                >
                  {c.last_name} {c.first_name} · {c.phone}
                </button>
              ))}
            </div>
            {draft.type === "training" ? (
              <>
                <select className="field mb-2" value={trainingKind} onChange={(e) => setTrainingKind(e.target.value)}>
                  <option value="light">Лёгкий старт · 1 000 ₽</option>
                  <option value="personal">Персональная</option>
                  <option value="split">Сплит</option>
                </select>
                <select className="field mb-2" value={trainerId} onChange={(e) => setTrainerId(e.target.value)}>
                  <option value="">Тренер</option>
                  {trainers
                    .filter((t) => t.branch_scope === "both" || t.branch_scope === draft.branchId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </>
            ) : null}
            <div className="mb-3">
              <div className="muted text-xs mb-1">Длительность</div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Длительность брони">
                {[60, 90, 120, 180].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className={`btn ${duration === mins ? "btn-accent" : "btn-ghost"}`}
                    aria-pressed={duration === mins}
                    onClick={() => setDuration(mins)}
                  >
                    {mins === 60 ? "1 ч" : mins === 90 ? "1,5 ч" : mins === 120 ? "2 ч" : "3 ч"}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              <button type="button" className={`btn ${racket ? "btn-accent" : "btn-ghost"}`} aria-pressed={racket} onClick={() => setRacket((v) => !v)}>
                Ракетка · 300 ₽
              </button>
              <button type="button" className={`btn ${balls ? "btn-accent" : "btn-ghost"}`} aria-pressed={balls} onClick={() => setBalls((v) => !v)}>
                Мячи · 100 ₽
              </button>
            </div>
            <div className="seg mb-3" role="group" aria-label="Оплата">
              <button type="button" data-on={!payNow} onClick={() => setPayNow(false)}>На месте</button>
              <button type="button" data-on={payNow} onClick={() => setPayNow(true)}>Оплачено</button>
            </div>
            {price ? (
              <div className="mb-3">
                <div className="display text-3xl">{formatMoney(price.total)}</div>
                <div className="price-split">
                  {price.hourly.map((part) => (
                    <div key={`${part.from}-${part.to}`}>
                      {slotLabel(part.from)}–{slotLabel(part.to)} · {formatMoney(part.rate)}/ч · {formatMoney((part.rate * (part.to - part.from)) / 60)}
                    </div>
                  ))}
                </div>
                <div className="muted text-sm">Аренда {formatMoney(price.rent)}{price.birthdayDiscount ? ` · скидка ${formatMoney(price.birthdayDiscount)}` : ""}{price.inventory ? ` · инвентарь ${formatMoney(price.inventory)}` : ""}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {price.hints.map((h) => (
                    <span key={h} className="badge">{h}</span>
                  ))}
                  {birthdayToday ? <span className="badge">−25% ДР уже в сумме</span> : null}
                </div>
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => setDraft(null)}>
                Закрыть
              </button>
              <button className="btn btn-accent" onClick={saveDraft}>
                Записать
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {selected ? (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="card modal-pop p-5 w-[min(460px,100%)]" onClick={(e) => e.stopPropagation()}>
            <div className="display text-2xl">{selected.title}</div>
            <div className="muted mb-3">
              {selected.client_name} {selected.client_phone} · {formatMoney(selected.price)} · {payLabel(selected.payment_status)}
              {discountChip(selected, date) ? ` · ${discountChip(selected, date)}` : ""}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-accent" onClick={() => window.dispatchEvent(new CustomEvent("fp-pay", { detail: { bookingId: selected.id } }))}>
                Оплатить
              </button>
              <button className="btn btn-ghost" onClick={() => window.dispatchEvent(new CustomEvent("fp-extend", { detail: { bookingId: selected.id } }))}>
                +1 час
              </button>
              <button className="btn btn-danger" onClick={() => window.dispatchEvent(new CustomEvent("fp-cancel", { detail: { bookingId: selected.id } }))}>
                Отменить
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={async () => {
                  const ok = await confirmAction("Удалить бронь? Её можно вернуть из корзины или кнопкой «Отменить».");
                  if (!ok) return;
                  await api(`/api/bookings/${selected.id}`, { method: "PATCH", body: JSON.stringify({ action: "delete" }) });
                  window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Бронь удалена" }));
                  setSelected(null);
                  load();
                }}
              >
                Удалить
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
