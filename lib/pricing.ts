import { isPeakDay } from "./time";

export type Inventory = {
  rackets?: number;
  balls3?: number;
  balls20?: number;
  balls50?: number;
  cannonHours?: number;
};

export type PriceInput = {
  date: string;
  startMin: number;
  endMin: number;
  courts: number;
  inventory?: Inventory;
  birthday?: boolean;
  trainingKind?: "light" | "personal" | "split" | null;
  type?: string;
};

export type PriceBreakdown = {
  rent: number;
  inventory: number;
  coefficient: number;
  birthdayDiscount: number;
  total: number;
  hourly: { from: number; to: number; rate: number }[];
  hints: string[];
  prepayRequired: boolean;
  cancelHours: number;
};

export function slotRate(date: string, minutes: number) {
  if (minutes >= 22 * 60 + 30 && minutes < 23 * 60 + 30) return 1500;
  const weekend = isPeakDay(date);
  const hour = Math.floor(minutes / 60);
  if (!weekend) return hour < 18 ? 2000 : 2800;
  return hour < 21 ? 2800 : 2000;
}

export function inventoryCost(inv: Inventory = {}) {
  return (
    (inv.rackets ?? 0) * 300 +
    (inv.balls3 ?? 0) * 100 +
    (inv.balls20 ?? 0) * 600 +
    (inv.balls50 ?? 0) * 1000 +
    (inv.cannonHours ?? 0) * 500
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function whole(value: unknown, min: number, max: number) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

export function parseQuoteInput(input: unknown): PriceInput {
  if (!input || typeof input !== "object") throw new Error("bad quote");
  const body = input as Record<string, unknown>;
  const date = String(body.date ?? "");
  const startMin = whole(body.startMin, 0, 24 * 60);
  const endMin = whole(body.endMin, 0, 24 * 60);
  const courts = whole(body.courts ?? 1, 1, 12);
  if (!DATE_RE.test(date) || startMin == null || endMin == null || courts == null || endMin <= startMin || endMin - startMin > 17 * 60) {
    throw new Error("bad quote");
  }
  const inv = body.inventory && typeof body.inventory === "object" ? (body.inventory as Record<string, unknown>) : {};
  const inventory: Inventory = {
    rackets: whole(inv.rackets ?? 0, 0, 20) ?? 0,
    balls3: whole(inv.balls3 ?? 0, 0, 20) ?? 0,
    balls20: whole(inv.balls20 ?? 0, 0, 20) ?? 0,
    balls50: whole(inv.balls50 ?? 0, 0, 20) ?? 0,
    cannonHours: whole(inv.cannonHours ?? 0, 0, 12) ?? 0,
  };
  const trainingKind = body.trainingKind === "light" || body.trainingKind === "personal" || body.trainingKind === "split" ? body.trainingKind : null;
  return {
    date,
    startMin,
    endMin,
    courts,
    inventory,
    birthday: Boolean(body.birthday),
    trainingKind,
    type: typeof body.type === "string" ? body.type : undefined,
  };
}

export function quote(input: PriceInput): PriceBreakdown {
  const safe = parseQuoteInput(input);
  const hints: string[] = [];
  const hourly: { from: number; to: number; rate: number }[] = [];
  let rent = 0;

  if (safe.trainingKind === "light") {
    rent = 1000;
    hints.push("«Лёгкий старт»: 1 000 ₽, корт, тренер, ракетка и мячи включены.");
  } else {
    for (let t = safe.startMin; t < safe.endMin; t += 30) {
      const rate = slotRate(safe.date, t);
      rent += rate / 2;
      const last = hourly[hourly.length - 1];
      if (last && last.rate === rate && last.to === t) last.to = t + 30;
      else hourly.push({ from: t, to: t + 30, rate });
    }
    rent *= safe.courts;
  }

  const multi = safe.courts >= 2 || safe.type === "tournament" || safe.type === "corporate";
  const coefficient = multi ? 1.2 : 1;
  if (multi) {
    rent = Math.round(rent * 1.2);
    hints.push("2+ корта или турнир: коэффициент 1,2 и 100% предоплата за 48 часов.");
  }

  const durationH = (safe.endMin - safe.startMin) / 60;
  if (durationH >= 3) hints.push("Бронь от 3 часов: SPA-зона в подарок.");
  if (safe.startMin <= 22 * 60 + 30 && safe.endMin >= 23 * 60 + 30) {
    hints.push("Ночной слот 22:30–23:30: корт 1 500 ₽.");
  }

  let birthdayDiscount = 0;
  if (safe.birthday) {
    birthdayDiscount = Math.round(rent * 0.25);
    hints.push("День рождения: скидка 25% на корты, ракетка и мячи в подарок.");
  }

  const inventory = safe.trainingKind === "light" ? 0 : inventoryCost(safe.inventory);
  const total = Math.max(0, Math.round(rent - birthdayDiscount + inventory));
  return {
    rent: Math.round(rent),
    inventory,
    coefficient,
    birthdayDiscount,
    total,
    hourly,
    hints,
    prepayRequired: multi,
    cancelHours: multi ? 48 : 24,
  };
}

export function cancelPolicy(startAt: Date, courts: number, type: string, now = new Date()) {
  const hours = (startAt.getTime() - now.getTime()) / 36e5;
  const limit = courts >= 2 || type === "tournament" || type === "corporate" ? 48 : 24;
  const allowed = hours >= limit;
  return {
    limit,
    hoursLeft: hours,
    refund: allowed,
    message: allowed
      ? courts >= 2 || type === "tournament" || type === "corporate"
        ? "Отмена вовремя: возврат предоплаты за вычетом расходов, не более 20%."
        : "Отмена вовремя: оплата возвращается."
      : `По правилам клуба отмена позже чем за ${limit} ч — оплата не возвращается.`,
  };
}
