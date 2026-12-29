export const TZ = "Asia/Omsk";
export const OPEN_MIN = 7 * 60;
export const CLOSE_MIN = 24 * 60;

export function omskParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: weekdayMap[parts.weekday] ?? 0,
  };
}

export function todayOmsk() {
  return omskParts().date;
}

export function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function isWeekend(isoDate: string) {
  const w = weekdayOf(isoDate);
  return w === 0 || w === 6;
}

const PUBLIC_HOLIDAYS = new Set(["01-01", "01-02", "01-03", "01-04", "01-05", "01-06", "01-07", "01-08", "02-23", "03-08", "05-01", "05-09", "06-12", "11-04"]);

export function isPublicHoliday(isoDate: string) {
  return PUBLIC_HOLIDAYS.has(isoDate.slice(5));
}

export function isPeakDay(isoDate: string) {
  return isWeekend(isoDate) || isPublicHoliday(isoDate);
}

export function atOmsk(isoDate: string, minutes: number) {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return new Date(`${isoDate}T${hh}:${mm}:00+06:00`);
}

export function minutesOf(iso: string | Date) {
  const parts = omskParts(typeof iso === "string" ? new Date(iso) : iso);
  return parts.hour * 60 + parts.minute;
}

export function dateOf(iso: string | Date) {
  return omskParts(typeof iso === "string" ? new Date(iso) : iso).date;
}

export function formatTime(iso: string | Date) {
  const p = omskParts(typeof iso === "string" ? new Date(iso) : iso);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function formatMoney(n: number) {
  const formatted = Math.round(n).toLocaleString("ru-RU").replace(/\u00a0/g, "\u202f");
  return `${formatted} ₽`;
}

export function ruDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function slotLabel(minutes: number) {
  const hh = String(Math.floor(minutes / 60) % 24).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}
