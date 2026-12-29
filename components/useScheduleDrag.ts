"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { api } from "@/lib/api";
import { quote } from "@/lib/pricing";
import { omskParts, slotLabel } from "@/lib/time";
import type { Booking, Court } from "@/lib/types";

const START = 7 * 60;
const END = 24 * 60;
const ROW = 54;

export type DragPreview = {
  id: string;
  mode: "move" | "resize";
  courtId: string;
  startMin: number;
  endMin: number;
  valid: boolean;
  reason: string;
  label: string;
  priceDelta: number;
  originTop: number;
  originLeft: number;
  originWidth: number;
  originHeight: number;
};

type Session = {
  booking: Booking;
  mode: "move" | "resize";
  pointerId: number;
  grabX: number;
  grabY: number;
  originLeft: number;
  originTop: number;
  originWidth: number;
  originHeight: number;
  startMin: number;
  endMin: number;
  lifted: boolean;
  touch: boolean;
  timer: number | null;
  card: HTMLElement;
  visualX: number;
  visualY: number;
  targetX: number;
  targetY: number;
};

type Flip = { id: string; left: number; top: number };

function minutesOfBooking(booking: Booking) {
  const start = omskParts(new Date(booking.start_at));
  const end = omskParts(new Date(booking.end_at));
  const startMin = start.hour * 60 + start.minute;
  let endMin = end.hour * 60 + end.minute;
  if (endMin === 0) endMin = 24 * 60;
  return { startMin, endMin };
}

function overlaps(bookings: Booking[], courtId: string, startMin: number, endMin: number, except: Set<string>) {
  return bookings.some((booking) => {
    if (except.has(booking.id) || booking.court_id !== courtId || booking.status === "cancelled") return false;
    const span = minutesOfBooking(booking);
    return span.startMin < endMin && span.endMin > startMin;
  });
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useScheduleDrag(opts: {
  date: string;
  courts: Court[];
  bookings: Booking[];
  gridScroll: RefObject<HTMLDivElement | null>;
  setBookings: (update: (rows: Booking[]) => Booking[]) => void;
  load: () => Promise<void>;
  enabled: boolean;
}) {
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const session = useRef<Session | null>(null);
  const previewRef = useRef<DragPreview | null>(null);
  const dragged = useRef(false);
  const flip = useRef<Flip | null>(null);
  const [flipGen, setFlipGen] = useState(0);
  const flipAnim = useRef<Animation | null>(null);
  const raf = useRef(0);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  previewRef.current = preview;

  const clearBody = () => {
    document.body.classList.remove("is-dragging");
    document.body.style.cursor = "";
  };

  const stopSpring = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
  };

  const applyTransform = (card: HTMLElement, x: number, y: number) => {
    card.style.transition = "none";
    card.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.02)`;
  };

  const spring = () => {
    const current = session.current;
    if (!current?.lifted) {
      raf.current = 0;
      return;
    }
    const ease = reducedMotion() ? 1 : 0.38;
    current.visualX += (current.targetX - current.visualX) * ease;
    current.visualY += (current.targetY - current.visualY) * ease;
    if (Math.abs(current.targetX - current.visualX) < 0.4) current.visualX = current.targetX;
    if (Math.abs(current.targetY - current.visualY) < 0.4) current.visualY = current.targetY;
    applyTransform(current.card, current.visualX, current.visualY);
    raf.current = requestAnimationFrame(spring);
  };

  const cancel = () => {
    const current = session.current;
    if (current?.timer) window.clearTimeout(current.timer);
    if (current?.card) {
      current.card.style.transition = "";
      current.card.style.transform = "";
    }
    stopSpring();
    session.current = null;
    setPreview(null);
    clearBody();
  };

  const hitTarget = (clientX: number, clientY: number, current: Session) => {
    const { courts, bookings } = optsRef.current;
    const duration = current.endMin - current.startMin;
    const grid = optsRef.current.gridScroll.current;
    const cardTop = clientY - current.grabY;
    const cardLeft = clientX - current.grabX;
    if (!grid) {
      return { courtId: current.booking.court_id, startMin: current.startMin, endMin: current.endMin, valid: false, reason: "Сетка недоступна", courtName: "", snapX: 0, snapY: 0 };
    }
    const slots = [...grid.querySelectorAll<HTMLElement>("[data-slot]")];
    let courtId = current.booking.court_id;
    let startMin = current.startMin;
    let endMin = current.endMin;
    if (current.mode === "move") {
      const under = slots.find((slot) => {
        const box = slot.getBoundingClientRect();
        return cardLeft + current.originWidth / 2 >= box.left && cardLeft + current.originWidth / 2 <= box.right;
      });
      if (under?.dataset.court) courtId = under.dataset.court;
      const col = slots.filter((slot) => slot.dataset.court === courtId);
      const first = col[0]?.getBoundingClientRect();
      if (first) {
        const raw = START + Math.round((cardTop - first.top) / ROW) * 30;
        startMin = Math.max(START, Math.min(END - duration, raw));
      }
      endMin = startMin + duration;
    } else {
      const delta = Math.round((clientY - (current.originTop + current.grabY)) / ROW) * 30;
      endMin = Math.max(current.startMin + 30, Math.min(END, current.endMin + delta));
    }
    const court = courts.find((item) => item.id === courtId);
    const group = current.booking.tournament_id ? bookings.filter((row) => row.tournament_id === current.booking.tournament_id) : [current.booking];
    const except = new Set(group.map((row) => row.id));
    let reason = "";
    if (!court) reason = "Корт не найден";
    else if (startMin < START || endMin > END) reason = "Вне часов работы";
    else if (current.mode === "resize") {
      if (group.some((row) => overlaps(bookings, row.court_id, startMin, endMin, except))) reason = "Слот занят";
    } else if (current.booking.tournament_id) {
      const ordered = courts.filter((item) => group.some((row) => row.court_id === item.id));
      const from = courts.findIndex((item) => item.id === current.booking.court_id);
      const to = courts.findIndex((item) => item.id === courtId);
      const shift = to - from;
      const next = ordered.map((item) => courts[courts.findIndex((row) => row.id === item.id) + shift]?.id);
      if (next.some((id) => !id)) reason = "Турнир не помещается на эти корты";
      else if (next.some((id) => overlaps(bookings, id!, startMin, endMin, except))) reason = "Слот занят";
    } else if (overlaps(bookings, courtId, startMin, endMin, except)) reason = "Слот занят";

    const colSlots = slots.filter((slot) => slot.dataset.court === courtId);
    const colBox = colSlots[0]?.getBoundingClientRect();
    const firstTop = colSlots[0]?.getBoundingClientRect().top ?? current.originTop;
    const snapTop = firstTop + ((startMin - START) / 30) * ROW + 2;
    const snapLeft = colBox ? colBox.left + 4 : current.originLeft;
    return {
      courtId,
      startMin,
      endMin,
      valid: !reason,
      reason,
      courtName: court?.name ?? "",
      snapX: snapLeft - current.originLeft,
      snapY: snapTop - current.originTop,
    };
  };

  const paint = (clientX: number, clientY: number) => {
    const current = session.current;
    if (!current?.lifted) return;
    const target = hitTarget(clientX, clientY, current);
    current.targetX = current.mode === "resize" ? 0 : clientX - current.grabX - current.originLeft;
    current.targetY = target.snapY;
    if (current.mode === "resize") current.targetY = 0;
    const nextPrice = quote({
      date: optsRef.current.date,
      startMin: target.startMin,
      endMin: target.endMin,
      courts: 1,
      type: current.booking.type,
      trainingKind: (current.booking.training_kind as "light" | "personal" | "split" | null) ?? null,
    }).total;
    const next: DragPreview = {
      id: current.booking.id,
      mode: current.mode,
      courtId: target.courtId,
      startMin: target.startMin,
      endMin: target.endMin,
      valid: target.valid,
      reason: target.reason,
      label: `${slotLabel(target.startMin)}–${slotLabel(target.endMin)} · ${target.courtName}`,
      priceDelta: nextPrice - current.booking.price,
      originTop: current.originTop,
      originLeft: current.originLeft,
      originWidth: current.originWidth,
      originHeight: current.originHeight,
    };
    const changed =
      !previewRef.current ||
      previewRef.current.courtId !== next.courtId ||
      previewRef.current.startMin !== next.startMin ||
      previewRef.current.endMin !== next.endMin ||
      previewRef.current.valid !== next.valid;
    previewRef.current = next;
    if (changed) setPreview(next);
    if (!raf.current) raf.current = requestAnimationFrame(spring);
    const grid = optsRef.current.gridScroll.current;
    if (grid) {
      const box = grid.getBoundingClientRect();
      if (clientY < box.top + 36) grid.scrollTop -= 18;
      if (clientY > box.bottom - 36) grid.scrollTop += 18;
      if (clientX < box.left + 36) grid.scrollLeft -= 18;
      if (clientX > box.right - 36) grid.scrollLeft += 18;
    }
  };

  const lift = (clientX: number, clientY: number) => {
    const current = session.current;
    if (!current || current.lifted) return;
    const box = current.card.getBoundingClientRect();
    current.lifted = true;
    dragged.current = true;
    current.originLeft = box.left;
    current.originTop = box.top;
    current.originWidth = box.width;
    current.originHeight = box.height;
    current.grabX = clientX - box.left;
    current.grabY = clientY - box.top;
    current.visualX = 0;
    current.visualY = 0;
    current.targetX = 0;
    current.targetY = 0;
    document.body.classList.add("is-dragging");
    document.body.style.cursor = "grabbing";
    if (current.touch) navigator.vibrate?.(12);
    paint(clientX, clientY);
  };

  const runFlip = (id: string, fromLeft: number, fromTop: number) => {
    flip.current = { id, left: fromLeft, top: fromTop };
    setFlipGen((n) => n + 1);
  };

  useLayoutEffect(() => {
    const pending = flip.current;
    if (!pending) return;
    flip.current = null;
    const card = document.querySelector<HTMLElement>(`[data-booking="${pending.id}"]`);
    if (!card) return;
    card.style.transition = "none";
    card.style.transform = "";
    const last = card.getBoundingClientRect();
    const dx = pending.left - last.left;
    const dy = pending.top - last.top;
    if (reducedMotion() || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) {
      card.style.transition = "";
      card.style.transform = "";
      return;
    }
    flipAnim.current?.cancel();
    card.classList.add("is-flipping");
    card.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    const anim = card.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: "translate3d(0px, 0px, 0)" },
      ],
      { duration: 180, easing: "ease-out", fill: "forwards" },
    );
    flipAnim.current = anim;
    const clear = () => {
      if (flipAnim.current !== anim) return;
      card.classList.remove("is-flipping");
      card.style.transition = "";
      card.style.transform = "";
      anim.cancel();
      flipAnim.current = null;
    };
    anim.onfinish = clear;
    anim.oncancel = () => {
      if (flipAnim.current === anim) flipAnim.current = null;
    };
  }, [flipGen]);

  const finish = async (clientX: number, clientY: number) => {
    const current = session.current;
    if (!current) return;
    if (current.timer) window.clearTimeout(current.timer);
    if (!current.lifted) {
      session.current = null;
      return;
    }
    paint(clientX, clientY);
    const target = previewRef.current;
    stopSpring();
    const release = current.card.getBoundingClientRect();
    session.current = null;
    clearBody();
    if (!target) {
      current.card.style.transform = "";
      setPreview(null);
      return;
    }
    if (!target.valid) {
      current.card.style.transition = reducedMotion() ? "none" : "transform 180ms ease-out";
      current.card.style.transform = "translate3d(0, 0, 0)";
      window.setTimeout(() => {
        current.card.style.transition = "";
        current.card.style.transform = "";
        setPreview(null);
      }, 180);
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: { text: target.reason || "Сюда перенести нельзя", undo: false } }));
      return;
    }
    const span = minutesOfBooking(current.booking);
    if (target.courtId === current.booking.court_id && target.startMin === span.startMin && target.endMin === span.endMin) {
      current.card.style.transform = "";
      setPreview(null);
      return;
    }
    const { date, courts, bookings, setBookings, load } = optsRef.current;
    const startAt = new Date(`${date}T${slotLabel(target.startMin)}:00+06:00`).toISOString();
    const endAt = new Date(`${date}T${slotLabel(target.endMin)}:00+06:00`).toISOString();
    const previous = bookings;
    setPreview(null);
    if (current.booking.tournament_id) {
      const group = bookings.filter((row) => row.tournament_id === current.booking.tournament_id);
      const ordered = courts.filter((court) => group.some((row) => row.court_id === court.id));
      const from = courts.findIndex((court) => court.id === current.booking.court_id);
      const to = courts.findIndex((court) => court.id === target.courtId);
      const shift = to - from;
      const nextCourts = ordered.map((court) => courts[courts.findIndex((row) => row.id === court.id) + shift]?.id).filter(Boolean) as string[];
      setBookings((rows) =>
        rows.map((row) => {
          if (row.tournament_id !== current.booking.tournament_id) return row;
          const index = ordered.findIndex((court) => court.id === row.court_id);
          const courtId = nextCourts[index] ?? row.court_id;
          return { ...row, court_id: courtId, start_at: startAt, end_at: endAt };
        }),
      );
      runFlip(current.booking.id, release.left, release.top);
      try {
        await api(`/api/tournaments/${current.booking.tournament_id}`, {
          method: "PATCH",
          body: JSON.stringify({ startAt, endAt, courtIds: nextCourts, branchId: courts.find((court) => court.id === target.courtId)?.branch_id }),
        });
        window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Турнир перенесён вместе с кортами" }));
        window.setTimeout(() => void load(), 240);
      } catch (error) {
        setBookings(() => previous);
        window.dispatchEvent(new CustomEvent("fp-toast", { detail: { text: `Не удалось перенести: ${error instanceof Error ? error.message : "ошибка"}`, undo: false } }));
      }
      return;
    }
    const nextPrice = quote({
      date,
      startMin: target.startMin,
      endMin: target.endMin,
      courts: 1,
      type: current.booking.type,
    }).total;
    setBookings((rows) =>
      rows.map((row) =>
        row.id === current.booking.id
          ? { ...row, court_id: target.courtId, branch_id: target.courtId.startsWith("line24") ? "line24" : "komarova", start_at: startAt, end_at: endAt, price: nextPrice }
          : row,
      ),
    );
    runFlip(current.booking.id, release.left, release.top);
    try {
      await api(`/api/bookings/${current.booking.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "move", courtId: target.courtId, startAt, endAt }),
      });
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: current.mode === "resize" ? "Длительность изменена" : "Бронь перенесена" }));
      window.setTimeout(() => void load(), 240);
    } catch (error) {
      setBookings(() => previous);
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: { text: `Не удалось перенести: ${error instanceof Error ? error.message : "ошибка"}`, undo: false } }));
    }
  };

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const current = session.current;
      if (!current || event.pointerId !== current.pointerId) return;
      const dist = Math.hypot(event.clientX - (current.originLeft + current.grabX || event.clientX), event.clientY - (current.originTop + current.grabY || event.clientY));
      if (!current.lifted) {
        const startDist = Math.hypot(event.clientX - current.grabX, event.clientY - current.grabY);
        if (current.touch) {
          if (startDist > 8 && current.timer) {
            window.clearTimeout(current.timer);
            current.timer = null;
            session.current = null;
          }
          return;
        }
        if (startDist < 3) return;
        lift(event.clientX, event.clientY);
      }
      event.preventDefault();
      paint(event.clientX, event.clientY);
      void dist;
    };
    const onUp = (event: PointerEvent) => {
      const current = session.current;
      if (!current || event.pointerId !== current.pointerId) return;
      void finish(event.clientX, event.clientY);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && session.current?.lifted) {
        event.preventDefault();
        cancel();
      }
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
      stopSpring();
    };
  }, []);

  const begin = (event: ReactPointerEvent<HTMLElement>, booking: Booking, mode: "move" | "resize") => {
    if (!opts.enabled || event.button !== 0) return;
    if ((event.target as HTMLElement).closest(".tour-resize, .booking-resize") && mode === "move") return;
    event.stopPropagation();
    const span = minutesOfBooking(booking);
    const touch = event.pointerType === "touch";
    const card = event.currentTarget.closest(".booking-card") as HTMLElement;
    card.setPointerCapture?.(event.pointerId);
    const next: Session = {
      booking,
      mode,
      pointerId: event.pointerId,
      grabX: event.clientX,
      grabY: event.clientY,
      originLeft: 0,
      originTop: 0,
      originWidth: 0,
      originHeight: 0,
      startMin: span.startMin,
      endMin: span.endMin,
      lifted: false,
      touch,
      timer: null,
      card,
      visualX: 0,
      visualY: 0,
      targetX: 0,
      targetY: 0,
    };
    session.current = next;
    dragged.current = false;
    if (touch) next.timer = window.setTimeout(() => lift(next.grabX, next.grabY), 250);
  };

  const consumeClick = () => {
    const skip = dragged.current;
    dragged.current = false;
    return skip;
  };

  return { preview, begin, cancel, consumeClick };
}
