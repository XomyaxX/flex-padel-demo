const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

export function seasonFromDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const quarter = Math.floor(((month ?? 1) - 1) / 3);
  const startMonth = quarter * 3 + 1;
  const round = (month ?? 1) - startMonth + 1;
  const season =
    quarter === 0 ? `зима ${(year ?? 2026) - 1}/${String(year).slice(-2)}`
    : quarter === 1 ? `весна ${year}`
    : quarter === 2 ? `лето ${year}`
    : `осень ${year}`;
  const start = Date.UTC(year ?? 2026, startMonth - 1, 1);
  const end = Date.UTC(year ?? 2026, startMonth + 2, 1);
  const now = Date.UTC(year ?? 2026, (month ?? 1) - 1, day ?? 1);
  const progress = Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100)));
  return {
    name: `Сезон ${season}`,
    round: `${round} (${MONTHS[(month ?? 1) - 1]})`,
    progress,
  };
}
