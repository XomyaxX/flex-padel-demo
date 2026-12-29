export type ClientScoreInput = {
  id: number;
  skill: number;
  preferred_branch: string;
  favorite_weekdays: number[];
  favorite_hour_start: number;
  favorite_hour_end: number;
  visit_count: number;
  cancel_count: number;
  no_show_count: number;
  tournament_count: number;
  ltv: number;
  avg_check: number;
  last_visit: string | null;
  last_called_at: string | null;
  segment: string;
};

export type TournamentScoreInput = {
  branch_id: string;
  weekday: number;
  hour: number;
  skill_min: number;
  skill_max: number;
};

export type ScoreStrategy = "attendance" | "vip" | "balance";

export type ScoreResult = {
  probability: number;
  reason: string;
  script: string;
};

const WEEKDAY_RU = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

export function scoreClient(
  client: ClientScoreInput,
  tournament: TournamentScoreInput,
  now = new Date(),
  strategy: ScoreStrategy = "balance",
): ScoreResult | null {
  if (client.last_called_at) {
    const days = (now.getTime() - new Date(client.last_called_at).getTime()) / 864e5;
    if (days < 3) return null;
  }

  const visits = Math.max(1, client.visit_count);
  const reliability = 1 - Math.min(0.75, (client.cancel_count + client.no_show_count) / visits);
  const days = client.favorite_weekdays ?? [];
  const dayHit = days.includes(tournament.weekday);
  const hourHit = tournament.hour >= client.favorite_hour_start && tournament.hour < client.favorite_hour_end;
  const branchHit = client.preferred_branch === tournament.branch_id;
  const skillMid = (tournament.skill_min + tournament.skill_max) / 2;
  const skillFit = Math.max(0, 1 - Math.abs(Number(client.skill) - skillMid) / 1.8);
  const inRange =
    Number(client.skill) >= tournament.skill_min - 0.2 && Number(client.skill) <= tournament.skill_max + 0.2;

  let recency = 0.25;
  if (client.last_visit) {
    const ago = (now.getTime() - new Date(client.last_visit).getTime()) / 864e5;
    recency = ago <= 7 ? 1 : ago <= 21 ? 0.78 : ago <= 45 ? 0.5 : 0.2;
  }

  let raw = 22;
  raw += dayHit ? 14 : 1;
  raw += hourHit ? 10 : 1;
  raw += branchHit ? 4 : 0;
  raw += skillFit * 7;
  raw += inRange ? 2 : -4;
  raw += reliability * 7;
  raw += recency * 7;
  raw += Math.min(7, client.tournament_count * 0.55);
  raw += Math.min(12, client.visit_count * 0.38);
  raw += Math.max(0, 2.2 - Math.abs(Number(client.skill) - skillMid));
  if (hourHit && client.favorite_hour_start === tournament.hour) raw += 1.4;
  raw -= Math.min(12, client.cancel_count * 3.2 + client.no_show_count * 4);
  if (client.segment === "tournament") raw += 1.5;
  if (client.segment === "frequent") raw += 1.2;
  if (client.segment === "sleeping") raw -= 14;
  if (client.segment === "newbie") raw -= 6;
  if (!dayHit) raw -= 6;
  if (!hourHit) raw -= 4;

  if (strategy === "attendance") {
    raw += reliability * 3 + Math.min(2, client.visit_count / 12);
    raw -= client.avg_check > 4500 ? 5 : 0;
  } else if (strategy === "vip") {
    raw += Math.min(7, client.avg_check / 900) + Math.min(3, client.ltv / 22000);
    if (client.segment === "vip") raw += 5;
    raw -= client.visit_count > 16 ? 5 : 0;
  } else {
    raw += Math.min(3, client.avg_check / 1200) + Math.min(3, client.visit_count / 12);
  }

  const probability = Math.max(8, Math.min(96, Math.round(raw)));
  const favDay = WEEKDAY_RU[dayHit ? tournament.weekday : (days[0] ?? tournament.weekday)];
  const reason = `${probability}% · играет по ${favDay} ${String(client.favorite_hour_start).padStart(2, "0")}:00–${String(client.favorite_hour_end).padStart(2, "0")}:00, ${client.visit_count} визитов, ${client.cancel_count} отмен, ур. ${Number(client.skill).toFixed(1)}`;
  const script =
    dayHit && hourHit
      ? `Коротко: «Вы обычно играете в это время. В ${WEEKDAY_RU[tournament.weekday]} собираем турнир вашего уровня, осталось несколько мест.»`
      : `Коротко: «Есть турнир под ваш уровень ${Number(client.skill).toFixed(1)}. Могу сразу поставить вас в список.»`;

  return { probability, reason, script };
}

export function segmentOf(c: {
  visit_count: number;
  avg_check: number;
  tournament_count: number;
  last_visit: string | null;
  ltv: number;
}) {
  const days = c.last_visit ? (Date.now() - new Date(c.last_visit).getTime()) / 864e5 : 999;
  if (c.visit_count <= 2) return "newbie";
  if (days > 60) return "sleeping";
  if (c.tournament_count >= 4) return "tournament";
  if (c.avg_check >= 3800 && c.visit_count < 10) return "vip";
  if (c.visit_count >= 16) return "frequent";
  if (c.ltv >= 40000 && c.visit_count < 12) return "vip";
  return "regular";
}
