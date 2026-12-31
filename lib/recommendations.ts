export const REC_TYPES = [
  "usual_slot",
  "cheap_window",
  "partner",
  "league_match",
  "tournament",
  "coach",
  "rental",
  "membership",
  "birthday",
  "spa",
  "friend",
  "winback",
] as const;

export type RecType = (typeof REC_TYPES)[number];

export const REC_LABEL: Record<RecType, string> = {
  usual_slot: "Привычное время",
  cheap_window: "Дешёвое окно",
  partner: "Партнёр по уровню",
  league_match: "Матч для повышения",
  tournament: "Приглашение на турнир",
  coach: "Тренировка",
  rental: "Аренда",
  membership: "Абонемент",
  birthday: "День рождения −25%",
  spa: "SPA на 3 часа",
  friend: "Приведи друга",
  winback: "Вернуть клиента",
};

export const PROMO_TYPES = new Set<RecType>(["cheap_window", "birthday", "spa", "friend", "membership", "winback"]);

export type RecStatus =
  | "draft"
  | "approved"
  | "auto"
  | "sent"
  | "shown"
  | "clicked"
  | "booked"
  | "ignored"
  | "declined"
  | "expired";

export const STATUS_LABEL: Record<RecStatus, string> = {
  draft: "Черновик",
  approved: "Подтверждено",
  auto: "Авто",
  sent: "Отправлено",
  shown: "Показано",
  clicked: "Нажато",
  booked: "Забронировано",
  ignored: "Пропущено",
  declined: "Отклонено",
  expired: "Истекло",
};

export const MATCH_LABEL: Record<string, string> = {
  pending: "На проверке",
  confirmed: "Подтверждён",
  disputed: "Спор",
};

const NEXT: Record<RecStatus, RecStatus[]> = {
  draft: ["approved", "auto", "declined"],
  approved: ["sent", "declined"],
  auto: ["sent", "declined"],
  sent: ["shown", "ignored", "expired"],
  shown: ["clicked", "ignored", "declined", "expired"],
  clicked: ["booked", "declined", "ignored"],
  booked: [],
  ignored: [],
  declined: [],
  expired: [],
};

export function canTransition(from: RecStatus, to: RecStatus) {
  return NEXT[from]?.includes(to) ?? false;
}

export type OfferCheck = {
  type: RecType;
  hourOmsk: number;
  sentThisWeek: number;
  weeklyCap: number;
  marketingConsent: boolean;
  optedOut: boolean;
  quietStart?: number;
  quietEnd?: number;
};

export function offerBlock(input: OfferCheck): string | null {
  if (input.optedOut) return "Клиент отказался от рекомендаций";
  if (PROMO_TYPES.has(input.type) && !input.marketingConsent) return "Нет согласия на рекламу";
  const quietStart = input.quietStart ?? 22;
  const quietEnd = input.quietEnd ?? 9;
  const quiet = input.hourOmsk >= quietStart || input.hourOmsk < quietEnd;
  if (quiet) return "Тихие часы";
  if (input.sentThisWeek >= input.weeklyCap) return "Лимит на неделю исчерпан";
  return null;
}

export function templateReason(type: RecType, level: number, division: string) {
  const label = REC_LABEL[type];
  return `${label}: уровень ${level.toFixed(1)}, дивизион ${division}. Текст собран по шаблону.`;
}

export function anonymizedPrompt(input: { type: RecType; level: number; division: string; segment: string; weekday: number; hour: number }) {
  return [
    "Составь одну короткую причину рекомендации для администратора клуба.",
    "Не используй имена, телефоны и адреса.",
    `type=${input.type}`,
    `level=${input.level.toFixed(1)}`,
    `division=${input.division}`,
    `segment=${input.segment}`,
    `weekday=${input.weekday}`,
    `hour=${input.hour}`,
  ].join("\n");
}
