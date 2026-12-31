import type { RecType } from "./recommendations";

const DAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const BRANCH: Record<string, string> = { komarova: "Комарова", line24: "24-я линия" };

export type ClientHabit = {
  id: number;
  favorite_weekdays: number[] | string | null;
  favorite_hour_start: number | null;
  visit_count: number | null;
  preferred_branch: string | null;
  last_visit: string | null;
  birthday: string | null;
  avg_check: number | null;
  level?: number | null;
};

function weekdays(value: ClientHabit["favorite_weekdays"]) {
  if (Array.isArray(value)) return value.map(Number).filter((day) => day >= 0 && day <= 6);
  if (typeof value === "string") return value.replace(/[{}]/g, "").split(",").map(Number).filter((day) => day >= 0 && day <= 6);
  return [2, 4];
}

function priceOf(hour: number) {
  if (hour >= 22 || hour < 9) return 2000;
  if (hour >= 17) return 2800;
  return 2000;
}

function visitsWord(count: number) {
  const n = Math.abs(count) % 100;
  const d = n % 10;
  if (n > 10 && n < 20) return `${count} визитов`;
  if (d === 1) return `${count} визит`;
  if (d >= 2 && d <= 4) return `${count} визита`;
  return `${count} визитов`;
}

function money(value: number) {
  return `${value.toLocaleString("ru-RU")} ₽`;
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

export function offerFor(type: RecType, client: ClientHabit, today: string) {
  const days = weekdays(client.favorite_weekdays);
  const day = DAYS[days[client.id % days.length] ?? 2] ?? "вт";
  const hour = client.favorite_hour_start ?? 19;
  const branch = BRANCH[client.preferred_branch ?? ""] ?? "Комарова";
  const court = ((client.id * 3) % 6) + 1;
  const price = priceOf(hour);
  const visits = client.visit_count ?? 0;
  const level = Number(client.level ?? 2.5).toFixed(1);
  const slot = `${day} ${String(hour).padStart(2, "0")}:00`;
  const place = `Корт ${court}, ${branch}`;

  if (type === "usual_slot") {
    return {
      reason: `Играет по ${days.map((item) => DAYS[item]).join(" и ")} ${String(hour).padStart(2, "0")}:00, ${visitsWord(visits)}; слот ${slot} ${place} свободен`,
      payload: { slot, court: place, price: money(price) },
    };
  }
  if (type === "cheap_window") {
    return {
      reason: `Обычный час ${String(hour).padStart(2, "0")}:00, ${visitsWord(visits)}; окно 22:30–23:30 на ${branch} стоит ${money(2000)} вместо ${money(price)}`,
      payload: { slot: "сегодня 22:30", court: `Корт ${court}, ${branch}`, price: money(2000) },
    };
  }
  if (type === "partner") {
    return {
      reason: `Уровень ${level}, обычно играет ${slot} на ${branch}; на этот слот можно поставить пару близкого уровня`,
      payload: { slot, court: place, price: "открытый матч" },
    };
  }
  if (type === "league_match") {
    return {
      reason: `Уровень ${level}, ${visitsWord(visits)}; для раунда свободен слот ${slot}, ${place}`,
      payload: { slot, court: place, price: "матч лиги" },
    };
  }
  if (type === "tournament") {
    return {
      reason: `Уровень ${level}, турниров в карточке достаточно для микста; ближайший слот ${slot}, ${branch}`,
      payload: { slot, court: branch, price: money(1500) },
    };
  }
  if (type === "coach") {
    return {
      reason: `После паузы уровень ${level}, ${visitsWord(visits)}; группа ${day} ${String(Math.max(10, hour - 1)).padStart(2, "0")}:00 на ${branch} ещё набирается`,
      payload: { slot: `${day} ${String(Math.max(10, hour - 1)).padStart(2, "0")}:00`, court: `группа, ${branch}`, price: money(1200) },
    };
  }
  if (type === "rental") {
    return {
      reason: `Бронь ${slot}, ${place}, ${visitsWord(visits)}; ракетку можно добавить к визиту`,
      payload: { slot, court: place, price: money(400) },
    };
  }
  if (type === "membership") {
    const spent = visits * (client.avg_check ?? price);
    const pack = 24000;
    const save = Math.max(0, spent - pack);
    return {
      reason: `${visitsWord(visits)} по средней цене ${money(client.avg_check ?? price)}; пакет 10 часов ${money(pack)}${save ? `, экономия около ${money(save)}` : ""}`,
      payload: { slot: "пакет 10 часов", court: branch, price: money(pack) },
    };
  }
  if (type === "birthday") {
    const birth = client.birthday?.slice(5) ?? "01-01";
    return {
      reason: `День рождения ${birth}, филиал ${branch}; скидка 25% на бронь ${slot}`,
      payload: { slot, court: place, price: "−25%" },
    };
  }
  if (type === "spa") {
    return {
      reason: `После игры ${slot} на ${branch} можно добавить 3 часа SPA`,
      payload: { slot: `${day} 16:00`, court: `SPA, ${branch}`, price: "входит в визит" },
    };
  }
  if (type === "friend") {
    return {
      reason: `Обычно приходит ${slot} на ${branch}, ${visitsWord(visits)}; бонус за друга ещё можно предложить`,
      payload: { slot, court: place, price: "час в подарок" },
    };
  }
  const ago = client.last_visit ? Math.max(1, daysBetween(client.last_visit.slice(0, 10), today)) : 40;
  return {
    reason: `Последний визит ${ago} дн. назад, привычные дни ${days.map((item) => DAYS[item]).join(" и ")} около ${String(hour).padStart(2, "0")}:00 на ${branch}`,
    payload: { slot, court: place, price: money(price) },
  };
}
