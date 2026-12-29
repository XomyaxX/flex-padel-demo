export function applyClubPromos(input: {
  startMin: number;
  endMin: number;
  base: number;
  birthday: boolean;
  hours: number;
}) {
  let total = input.base;
  const notes: string[] = [];
  if (input.startMin >= 22 * 60 + 30 && input.endMin <= 23 * 60 + 30) {
    total = 1500;
    notes.push("Ночной слот 22:30–23:30 = 1500 ₽");
  }
  if (input.birthday) {
    total = Math.round(total * 0.75);
    notes.push("День рождения −25% и бесплатный инвентарь");
  }
  if (input.hours >= 3) notes.push("3 часа — бесплатный SPA");
  return { total, notes };
}

export const POS_PRICES = {
  racket: 300,
  balls1: 100,
  balls2: 600,
  balls3: 1000,
  cannon: 500,
} as const;
