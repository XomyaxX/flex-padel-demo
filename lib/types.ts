export type BranchId = "komarova" | "line24" | "all";

export type BookingType = "rental" | "tournament" | "training" | "corporate" | "lead";

export type Booking = {
  id: string;
  court_id: string;
  branch_id: string;
  type: BookingType;
  status: string;
  start_at: string;
  end_at: string;
  client_id: number | null;
  trainer_id: string | null;
  tournament_id: string | null;
  title: string;
  players: number;
  price: number;
  inventory: Record<string, number>;
  payment_status: string;
  source: string;
  notes: string;
  training_kind: string | null;
  client_name?: string | null;
  client_phone?: string | null;
  trainer_name?: string | null;
  tournament_filled?: number | null;
  tournament_capacity?: number | null;
  tournament_format?: string | null;
  tournament_name?: string | null;
  client_birthday?: string | null;
  membership_id?: string | null;
};

export type Court = { id: string; branch_id: string; name: string; sort_order: number };

export type ClientRow = {
  id: number;
  last_name: string;
  first_name: string;
  patronymic: string;
  phone: string;
  skill: number;
  preferred_branch: string;
  favorite_weekdays: number[];
  favorite_hour_start: number;
  favorite_hour_end: number;
  visit_count: number;
  cancel_count: number;
  no_show_count: number;
  tournament_count: number;
  ltv?: number;
  avg_check?: number;
  is_demo?: boolean;
  last_visit: string | null;
  birthday: string;
  segment: string;
  last_called_at: string | null;
  notes: string;
};

export function clientName(c: { last_name: string; first_name: string; patronymic?: string }) {
  return `${c.last_name} ${c.first_name}${c.patronymic ? ` ${c.patronymic}` : ""}`;
}

export const SEGMENT_LABEL: Record<string, string> = {
  frequent: "Частый игрок",
  vip: "VIP · высокий чек",
  tournament: "Турнирный",
  sleeping: "Спящий",
  newbie: "Новичок",
  regular: "Обычный",
};
