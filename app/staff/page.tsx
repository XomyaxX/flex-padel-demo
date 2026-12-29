"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DemoDataBadge } from "@/components/DemoDataBadge";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/time";

type Staff = {
  id: string;
  name: string;
  role: string;
  branch_id: string | null;
  phone: string | null;
  specialization: string | null;
};
type Shift = { id: string; staff_id: string; work_date: string; start_hour: number; end_hour: number; branch_id: string };
type Load = { trainer_id: string; sessions: number; revenue: number };

const FILTERS = [
  ["all", "Все"],
  ["Тренер", "Тренеры"],
  ["Администратор", "Администраторы"],
  ["Управляющая", "Управляющие"],
] as const;

function sessionsLabel(n: number) {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return `${n} занятие`;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return `${n} занятия`;
  return `${n} занятий`;
}

export default function StaffPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [load, setLoad] = useState<Load[]>([]);
  const [role, setRole] = useState<(typeof FILTERS)[number][0]>("all");
  const [demo, setDemo] = useState(false);
  const [canSeePay, setCanSeePay] = useState(false);
  useEffect(() => {
    api<{ staff: Staff[]; shifts: Shift[]; load: Load[]; canSeePay?: boolean }>("/api/staff").then((r) => {
      setStaff(r.staff);
      setShifts(r.shifts);
      setLoad(r.load);
      setCanSeePay(Boolean(r.canSeePay));
    });
    api<{ demo?: boolean; canSeePay?: boolean }>("/api/me").then((me) => {
      setDemo(Boolean(me.demo));
      if (me.demo) setCanSeePay(true);
    }).catch(() => undefined);
  }, []);
  const visible = useMemo(() => (role === "all" ? staff : staff.filter((s) => s.role === role)), [role, staff]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="display text-3xl">Сотрудники</div>
          <DemoDataBadge show={demo} />
        </div>
        <Link className="btn btn-ghost" href="/staff/access">Доступ</Link>
      </div>
      <div className="seg self-start flex-wrap">
        {FILTERS.map(([id, label]) => (
          <button key={id} data-on={role === id} onClick={() => setRole(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {visible.map((s) => {
          const l = load.find((x) => x.trainer_id === s.id.replace("tr-", ""));
          const todayShift = shifts.find((x) => x.staff_id === s.id);
          return (
            <div key={s.id} className="card p-4">
              <div className="font-semibold">{s.name}</div>
              <div className="muted text-sm">
                {s.role}
                {s.branch_id ? ` · ${s.branch_id === "komarova" ? "Комарова" : "24-я линия"}` : " · оба филиала"}
              </div>
              {s.specialization ? <div className="text-sm mt-1">{s.specialization}</div> : null}
              {s.phone ? <div className="muted text-sm">{s.phone}</div> : null}
              {todayShift ? (
                <div className="mt-2 text-sm">
                  Смена {todayShift.start_hour}:00–{todayShift.end_hour}:00
                </div>
              ) : null}
              {l ? (
                <div className="mt-2">
                  {sessionsLabel(l.sessions)}
                  {canSeePay && l.revenue ? ` · начисление ориентир ${formatMoney(Math.round(l.revenue * 0.35))}` : ""}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
