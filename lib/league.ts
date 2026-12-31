export type DivisionId = "bronze" | "silver" | "gold" | "elite";

export type DivisionBounds = {
  bronzeMax: number;
  silverMax: number;
  goldMax: number;
};

export const DEFAULT_BOUNDS: DivisionBounds = { bronzeMax: 2.4, silverMax: 3.4, goldMax: 4.9 };

export const DIVISION_LABEL: Record<DivisionId, string> = {
  bronze: "Бронза",
  silver: "Серебро",
  gold: "Золото",
  elite: "Flex Elite",
};

export function clampLevel(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(7, Math.max(0, value)) * 100) / 100;
}

export function expectedScore(level: number, opponent: number) {
  return 1 / (1 + 10 ** ((opponent - level) / 1.2));
}

export function kFactor(matchesPlayed: number, calibration = 12) {
  return matchesPlayed < calibration ? 0.36 : 0.12;
}

export function applyLevel(level: number, opponent: number, won: boolean, matchesPlayed: number, calibration = 12) {
  const actual = won ? 1 : 0;
  const next = level + kFactor(matchesPlayed, calibration) * (actual - expectedScore(level, opponent));
  return clampLevel(next);
}

export function divisionFor(level: number, bounds: DivisionBounds = DEFAULT_BOUNDS): DivisionId {
  const value = clampLevel(level);
  if (value <= bounds.bronzeMax) return "bronze";
  if (value <= bounds.silverMax) return "silver";
  if (value <= bounds.goldMax) return "gold";
  return "elite";
}

export function calibrated(matchesPlayed: number, calibration = 12) {
  return matchesPlayed >= calibration;
}

export type StandingRow = {
  id: string;
  division: DivisionId;
  points: number;
};

const ORDER: DivisionId[] = ["bronze", "silver", "gold", "elite"];

export function promoteRound(rows: StandingRow[], slots = 2): StandingRow[] {
  const next = rows.map((row) => ({ ...row }));
  for (let i = 0; i < ORDER.length; i++) {
    const division = ORDER[i];
    const group = next.filter((row) => row.division === division).sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
    if (i < ORDER.length - 1) {
      for (const row of group.slice(0, slots)) row.division = ORDER[i + 1];
    }
    if (i > 0) {
      for (const row of group.slice(-slots)) {
        if (group.length > slots) row.division = ORDER[i - 1];
      }
    }
  }
  return next;
}

export type PlayedMatch = {
  a: number;
  b: number;
  score: string;
  playedAt: string;
};

export function abuseFlags(matches: PlayedMatch[], now = Date.now()) {
  const flags: { kind: "repeat" | "pattern"; detail: string }[] = [];
  const recent = matches.filter((match) => now - Date.parse(match.playedAt) <= 14 * 86400000);
  const pairs = new Map<string, number>();
  const patterns = new Map<string, number>();
  for (const match of recent) {
    const key = [Math.min(match.a, match.b), Math.max(match.a, match.b)].join(":");
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
    patterns.set(match.score, (patterns.get(match.score) ?? 0) + 1);
  }
  for (const [key, count] of pairs) {
    if (count >= 3) flags.push({ kind: "repeat", detail: `Пара ${key} сыграла ${count} раза за 14 дней` });
  }
  for (const [score, count] of patterns) {
    if (/^6-0 6-0$/.test(score) && count >= 2) {
      flags.push({ kind: "pattern", detail: `Счёт ${score} повторился ${count} раза` });
    }
  }
  return flags;
}

export function pairKey(a: number, b: number) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function shortName(first: string, last: string) {
  const initial = last.trim().slice(0, 1);
  return initial ? `${first.trim()} ${initial}.` : first.trim();
}

export function levelDelta(level: number, opponent: number, won: boolean, matchesPlayed: number, calibration = 12) {
  return Math.round((applyLevel(level, opponent, won, matchesPlayed, calibration) - clampLevel(level)) * 100) / 100;
}

export function winnerFromScore(score: string): "a" | "b" | null {
  const sets = score.trim().split(/\s+/).map((set) => set.split("-").map(Number));
  if (sets.length < 2 || sets.some((set) => set.length !== 2 || set.some((game) => !Number.isInteger(game)))) return null;
  let wonA = 0;
  let wonB = 0;
  for (const [a, b] of sets) {
    if (a === b) return null;
    if (a > b) wonA += 1;
    else wonB += 1;
  }
  if (wonA === wonB) return null;
  return wonA > wonB ? "a" : "b";
}

export function naturalLevels(levels: number[], salt: number) {
  const copy = [...levels];
  return copy.map((_, index) => copy[(index * 5 + salt) % copy.length]!);
}
