"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DayPlan } from "@/components/DayPlan";
import { ScheduleBoard } from "@/components/ScheduleBoard";
import { todayOmsk } from "@/lib/time";

const SCROLL = `
(function () {
  var tries = 0;
  function place() {
    var el = document.querySelector(".schedule-grid");
    if (!el) {
      if (tries++ < 40) requestAnimationFrame(place);
      return;
    }
    if (el.dataset.scrolled === "1") return;
    var omsk = new Date(Date.now() + 6 * 3600 * 1000);
    var min = omsk.getUTCHours() * 60 + omsk.getUTCMinutes();
    var top = Math.max(0, ((min - 420) / 30) * 54 - 8);
    el.scrollTop = top;
  }
  place();
})();
`;

function HomeInner() {
  const params = useSearchParams();
  const raw = params.get("date");
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayOmsk();
  return (
    <div className="home-stack">
      <script dangerouslySetInnerHTML={{ __html: SCROLL }} />
      <ScheduleBoard key={date} />
      <DayPlan />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="muted">Загружаем расписание…</div>}>
      <HomeInner />
    </Suspense>
  );
}
