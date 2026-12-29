"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { omskParts, todayOmsk } from "@/lib/time";

type Item = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  action: string;
  payload: Record<string, string | number | null>;
};

const KIND: Record<string, string> = {
  lead: "Заявка",
  unpaid: "Оплата",
  call: "Турнир",
  waitlist: "Ожидание",
  birthday: "День рождения",
  churn: "Риск ухода",
};

export function DayPlan() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [forcedRail, setForcedRail] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    api<{ items: Item[] }>("/api/day-plan")
      .then((data) => setItems(data.items))
      .catch(() => undefined);
  }, []);

  const persist = useCallback((next: boolean) => {
    setOpen(next);
    localStorage.setItem("fp-day-plan", next ? "1" : "0");
  }, []);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1280px)");
    const fitsOpenPanel = () => {
      const width = window.innerWidth;
      if (width < 1280) return true;
      const sidebar = width >= 861 ? 232 : 0;
      const pad = 40;
      const avail = width - sidebar - pad - 10 - 340;
      return avail >= 64 + 6 * 120;
    };
    const sync = () => {
      setDesktop(wide.matches);
      setForcedRail(wide.matches && !fitsOpenPanel());
    };
    sync();
    wide.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    const saved = localStorage.getItem("fp-day-plan");
    setOpen(saved == null ? wide.matches : saved === "1");
    load();
    const onOpen = () => persist(true);
    const onRefresh = () => load();
    window.addEventListener("fp-open-day-plan", onOpen);
    window.addEventListener("fp-refresh", onRefresh);
    return () => {
      wide.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("fp-open-day-plan", onOpen);
      window.removeEventListener("fp-refresh", onRefresh);
    };
  }, [load, persist]);

  async function run(item: Item) {
    setBusy(item.id);
    try {
      if (item.kind === "lead") {
        const branchId = String(item.payload.branchId || "komarova");
        const preferred = item.payload.preferredAt ? omskParts(new Date(String(item.payload.preferredAt))) : null;
        const date = preferred?.date ?? todayOmsk();
        const startMin = preferred ? preferred.hour * 60 : 20 * 60;
        const courts = branchId === "line24" ? [1, 2, 3, 4, 5, 6].map((n) => `line24-${n}`) : [1, 2, 3, 4, 5, 6].map((n) => `komarova-${n}`);
        let placed = false;
        for (const courtId of courts) {
          try {
            await api("/api/bookings", {
              method: "POST",
              body: JSON.stringify({
                courtId,
                branchId,
                date,
                startMin,
                endMin: startMin + 60,
                type: "lead",
                title: `Заявка · ${item.payload.name}`,
                source: item.payload.source,
                leadId: item.payload.leadId,
                notes: item.payload.comment,
              }),
            });
            placed = true;
            break;
          } catch {
            /* next court */
          }
        }
        if (!placed) throw new Error("На это время нет свободного корта");
      } else if (item.kind === "unpaid") {
        await api(`/api/bookings/${item.payload.bookingId}`, { method: "PATCH", body: JSON.stringify({ action: "pay" }) });
      } else if (item.kind === "call") {
        await api(`/api/tournaments/${item.payload.tournamentId}/call`, {
          method: "POST",
          body: JSON.stringify({ clientId: item.payload.clientId, outcome: "booked" }),
        });
      } else if (item.kind === "waitlist") {
        await api("/api/day-plan", {
          method: "POST",
          body: JSON.stringify({ action: "offer", waitId: item.payload.waitId, phone: item.payload.phone }),
        });
      } else if (item.payload.clientId) {
        router.push(`/clients/${item.payload.clientId}`);
        return;
      }
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: "Готово" }));
      window.dispatchEvent(new Event("fp-refresh"));
      load();
    } catch (error) {
      window.dispatchEvent(new CustomEvent("fp-toast", { detail: error instanceof Error ? error.message : "Не получилось" }));
    } finally {
      setBusy("");
    }
  }

  const list = (
    <div className="day-plan-list">
      {items.map((item) => (
        <div key={item.id} className="day-plan-row">
          <div>
            <div className="muted text-xs">{KIND[item.kind] ?? item.kind}</div>
            <div className="font-semibold">{item.title}</div>
            <div className="muted text-sm">{item.detail}</div>
          </div>
          <button className="btn btn-accent" type="button" disabled={busy === item.id} onClick={() => run(item)}>
            {item.action}
          </button>
        </div>
      ))}
      {!items.length ? <div className="muted p-3">На сегодня дел нет.</div> : null}
    </div>
  );

  if (desktop) {
    const showPanel = open && !forcedRail;
    return (
      <aside className={showPanel ? "day-plan-panel" : "day-plan-rail"}>
        <button
          className="day-plan-toggle"
          type="button"
          data-view="1"
          aria-label={showPanel ? "Свернуть план дня" : `План дня, ${items.length}`}
          onClick={() => {
            if (forcedRail) return;
            persist(!open);
          }}
        >
          {showPanel ? <span className="display text-lg">План дня</span> : <span className="day-plan-count">{items.length}</span>}
          {showPanel ? <span className="muted text-xs">{items.length} дел</span> : null}
        </button>
        {showPanel ? list : null}
      </aside>
    );
  }

  return (
    <>
      <button className="day-plan-badge" type="button" data-view="1" onClick={() => persist(true)}>
        План дня · {items.length}
      </button>
      {open ? (
        <div className="day-plan-sheet" onClick={() => persist(false)}>
          <div className="day-plan-sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="day-plan-toggle">
              <span className="display text-xl">План дня администратора</span>
              <button className="btn btn-ghost" type="button" data-view="1" onClick={() => persist(false)}>
                Закрыть
              </button>
            </div>
            {list}
          </div>
        </div>
      ) : null}
    </>
  );
}
