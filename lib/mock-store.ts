import { FIRST_F, FIRST_M, LAST, LAST_F, PATR_F, PATR_M } from "./names";
import { irand, mulberry32, pick } from "./rng";
import { scoreClient, type ClientScoreInput, type ScoreStrategy } from "./scoring";
import { addDays, dateOf, omskParts, todayOmsk, weekdayOf } from "./time";
import type { Booking, ClientRow, Court } from "./types";

export type DemoClient = ClientRow & {
  tags: string[];
  deleted_at: string | null;
  last_called_at: string | null;
  no_show_count: number;
  tournament_count: number;
  ltv: number;
  avg_check: number;
};

export type Tournament = {
  id: string;
  name: string;
  branch_id: string;
  start_at: string;
  end_at: string;
  capacity: number;
  skill_min: number;
  skill_max: number;
  court_ids: string[];
  status: string;
  entry_fee: number;
  format: string;
};

export type Player = {
  tournament_id: string;
  client_id: number;
  status: string;
  payment_status: string;
  last_name: string;
  first_name: string;
  phone: string;
  skill: number;
};

export type Match = {
  id: string;
  tournament_id: string;
  round_no: number;
  court_id: string | null;
  side_a: string;
  side_b: string;
  score_a: number | null;
  score_b: number | null;
  status: string;
};

const BRANCHES = [
  { id: "komarova", name: "Комарова", short_name: "Комарова", address: "Учебный адрес, 1", phone: "+7 900 000-00-21", telegram: "@demo_club", manager_name: "Управляющий Пример", manager_phone: "+7 900 000-00-03" },
  { id: "line24", name: "24-я линия", short_name: "24-я линия", address: "Учебный адрес, 2", phone: "+7 900 000-00-22", telegram: "@demo_club", manager_name: "Управляющий Пример", manager_phone: "+7 900 000-00-03" },
];

export const COURTS: Court[] = [1, 2, 3, 4, 5, 6].flatMap((n) => [
  { id: `komarova-${n}`, branch_id: "komarova", name: `Корт ${n}`, sort_order: n },
  { id: `line24-${n}`, branch_id: "line24", name: `Корт ${n}`, sort_order: n },
]);

const TRAINERS = [
  { id: "demo-tr-1", name: "Тренер Пример", branch_scope: "komarova", specialization: "Учебная группа", bio: "Демо", photo_url: null, page_url: null },
  { id: "demo-tr-2", name: "Тренер Образец", branch_scope: "line24", specialization: "Учебная группа", bio: "Демо", photo_url: null, page_url: null },
];

function phoneOf(id: number) {
  if (id === 1) return "+79031000001";
  if (id === 21) return "+79031000021";
  const n = String(1000000 + id).slice(-7);
  return `+7900${n}`;
}

function iso(date: string, min: number) {
  const hh = String(Math.floor(min / 60)).padStart(2, "0");
  const mm = String(min % 60).padStart(2, "0");
  return `${date}T${hh}:${mm}:00+06:00`;
}

function clientName(c: DemoClient) {
  return `${c.last_name} ${c.first_name}`;
}

function buildClients(): DemoClient[] {
  const rand = mulberry32(20261229);
  const today = todayOmsk();
  const segments = ["frequent", "vip", "tournament", "sleeping", "newbie", "regular"];
  return Array.from({ length: 3000 }, (_, i) => {
    const id = i + 1;
    const female = rand() > 0.48;
    const visit = irand(rand, 0, 28);
    const lastOffset = visit === 0 ? 80 : irand(rand, 1, 70);
    const skill = Math.round((2 + rand() * 3) * 2) / 2;
    const avg = irand(rand, 1800, 5200);
    return {
      id,
      last_name: female ? pick(rand, LAST_F) : pick(rand, LAST),
      first_name: female ? pick(rand, FIRST_F) : pick(rand, FIRST_M),
      patronymic: female ? pick(rand, PATR_F) : pick(rand, PATR_M),
      phone: phoneOf(id),
      skill,
      preferred_branch: rand() > 0.45 ? "komarova" : "line24",
      favorite_weekdays: [irand(rand, 1, 5), irand(rand, 2, 6)].filter((v, idx, arr) => arr.indexOf(v) === idx),
      favorite_hour_start: pick(rand, [10, 12, 18, 19, 20]),
      favorite_hour_end: 22,
      visit_count: visit,
      cancel_count: irand(rand, 0, 3),
      no_show_count: irand(rand, 0, 2),
      tournament_count: irand(rand, 0, 8),
      ltv: visit * avg,
      avg_check: avg,
      is_demo: true,
      last_visit: addDays(today, -lastOffset),
      birthday: `19${irand(rand, 70, 99)}-${String(irand(rand, 1, 12)).padStart(2, "0")}-${String(irand(rand, 1, 28)).padStart(2, "0")}`,
      segment: segments[id % segments.length]!,
      last_called_at: null,
      notes: "Выдуманный клиент демо-версии",
      tags: id % 7 === 0 ? ["турнир"] : [],
      deleted_at: null,
    };
  });
}

function booking(partial: Partial<Booking> & Pick<Booking, "id" | "court_id" | "branch_id" | "start_at" | "end_at" | "title">): Booking {
  return {
    type: "rental",
    status: "confirmed",
    client_id: null,
    trainer_id: null,
    tournament_id: null,
    players: 4,
    price: 2800,
    inventory: {},
    payment_status: "paid",
    source: "desk",
    notes: "",
    training_kind: null,
    client_name: null,
    client_phone: null,
    trainer_name: null,
    ...partial,
  };
}

export type Store = {
  clients: DemoClient[];
  bookings: Booking[];
  tournaments: Tournament[];
  players: Player[];
  matches: Match[];
  leads: { id: string; name: string; phone: string; branch_id: string; preferred_at: string; comment: string; source: string; status: string }[];
  waitlist: { id: number; court_id: string; branch_id: string; start_at: string; client_id: number; status: string; last_name: string; first_name: string; phone: string }[];
  calls: { id: string; provider: string; phone: string; client_id: number | null; client_name: string | null; outcome: string; created_at: string }[];
  notifications: { id: string; channel: string; template: string; recipient: string; body: string; status: string }[];
  audit: { id: string; entity: string; entity_id: string; action: string; created_at: string; actor: string }[];
  access: { email: string; role: string; display_name: string }[];
  cash: {
    id: string;
    branch_id: string;
    opened_by: string;
    opened_at: string;
    closed_at: string | null;
    cash_open: number;
    cash_total: number;
    card_total: number;
    sbp_total: number;
  } | null;
  memberships: { id: string; client_id: number; kind: string; title: string; hours_left: number; balance: number; status: string; last_name: string; first_name: string }[];
  trashClients: DemoClient[];
  trashBookings: Booking[];
  undo: null | (() => void);
};

let store: Store | null = null;

export function getStore(): Store {
  if (!store) store = seed();
  return store;
}

function seed(): Store {
  const clients = buildClients();
  const today = todayOmsk();
  const bookings: Booking[] = [];
  let n = 1;
  for (const day of [-1, 0, 1, 2]) {
    const date = addDays(today, day);
    for (const court of COURTS) {
      const slots = day === 0 ? [10, 12, 16, 18, 20] : [11, 18, 20];
      for (const hour of slots) {
        if ((court.sort_order + hour + day) % 3 === 0) continue;
        const client = clients[(n * 17) % 3000]!;
        const training = hour === 12 && court.sort_order <= 2;
        bookings.push(
          booking({
            id: `bk-${n}`,
            court_id: court.id,
            branch_id: court.branch_id,
            type: training ? "training" : "rental",
            start_at: iso(date, hour * 60),
            end_at: iso(date, hour * 60 + (training ? 90 : 60)),
            client_id: client.id,
            trainer_id: training ? (court.branch_id === "komarova" ? "demo-tr-1" : "demo-tr-2") : null,
            trainer_name: training ? (court.branch_id === "komarova" ? "Тренер Пример" : "Тренер Образец") : null,
            title: clientName(client),
            client_name: clientName(client),
            client_phone: client.phone,
            client_birthday: client.birthday,
            price: hour >= 18 ? 2800 : 2000,
            payment_status: n % 5 === 0 ? "debt" : "paid",
            training_kind: training ? "light" : null,
          }),
        );
        n += 1;
      }
    }
  }

  const tournaments: Tournament[] = [
    {
      id: "tn-smart",
      name: "Умный подбор и обзвон",
      branch_id: "komarova",
      start_at: iso(addDays(today, 2), 18 * 60),
      end_at: iso(addDays(today, 2), 21 * 60),
      capacity: 20,
      skill_min: 3,
      skill_max: 4.5,
      court_ids: ["komarova-1", "komarova-2", "komarova-3"],
      status: "open",
      entry_fee: 1500,
      format: "americano",
    },
    {
      id: "tn-mix",
      name: "Микст Комарова",
      branch_id: "komarova",
      start_at: iso(addDays(today, 4), 11 * 60),
      end_at: iso(addDays(today, 4), 14 * 60),
      capacity: 16,
      skill_min: 2.5,
      skill_max: 4,
      court_ids: ["komarova-4", "komarova-5"],
      status: "open",
      entry_fee: 1200,
      format: "mexicano",
    },
    {
      id: "tn-sat-mix",
      name: "Субботний микст",
      branch_id: "komarova",
      start_at: iso(addDays(today, 5), 18 * 60),
      end_at: iso(addDays(today, 5), 21 * 60),
      capacity: 16,
      skill_min: 2.5,
      skill_max: 4,
      court_ids: ["komarova-1", "komarova-2"],
      status: "open",
      entry_fee: 1200,
      format: "americano",
    },
    {
      id: "tn-open",
      name: "Вечер 24-я линия",
      branch_id: "line24",
      start_at: iso(addDays(today, 3), 19 * 60),
      end_at: iso(addDays(today, 3), 22 * 60),
      capacity: 20,
      skill_min: 3,
      skill_max: 5,
      court_ids: ["line24-1", "line24-2", "line24-3"],
      status: "open",
      entry_fee: 1500,
      format: "round",
    },
  ];

  for (const t of tournaments) {
    const date = t.start_at.slice(0, 10);
    const startMin = omskParts(new Date(t.start_at)).hour * 60;
    const endMin = omskParts(new Date(t.end_at)).hour * 60;
    for (const courtId of t.court_ids) {
      bookings.push(
        booking({
          id: `bk-${t.id}-${courtId}`,
          court_id: courtId,
          branch_id: t.branch_id,
          type: "tournament",
          start_at: iso(date, startMin),
          end_at: iso(date, endMin),
          tournament_id: t.id,
          title: t.name,
          tournament_name: t.name,
          tournament_capacity: t.capacity,
          tournament_filled: 8,
          tournament_format: t.format,
          price: 0,
          payment_status: "paid",
        }),
      );
    }
  }

  const players: Player[] = [];
  for (const t of tournaments) {
    for (let i = 0; i < 8; i++) {
      const c = clients[40 + i + tournaments.indexOf(t) * 10]!;
      players.push({
        tournament_id: t.id,
        client_id: c.id,
        status: "confirmed",
        payment_status: i % 3 === 0 ? "debt" : "paid",
        last_name: c.last_name,
        first_name: c.first_name,
        phone: c.phone,
        skill: c.skill,
      });
    }
  }

  const leads = [
    { id: "lead-1", name: "Гость Пример", phone: "+79000000011", branch_id: "komarova", preferred_at: iso(today, 18 * 60), comment: "Учебная заявка", source: "site", status: "new" },
    { id: "lead-2", name: "Гость Образец", phone: "+79000000012", branch_id: "line24", preferred_at: iso(today, 20 * 60), comment: "Хочет вечерний корт", source: "site", status: "new" },
    { id: "lead-3", name: "Гость Макет", phone: "+79000000013", branch_id: "komarova", preferred_at: iso(addDays(today, 1), 12 * 60), comment: "Первый визит", source: "telegram", status: "new" },
  ];

  const waitClient = clients[8]!;
  const waitlist = [
    {
      id: 1,
      court_id: "komarova-2",
      branch_id: "komarova",
      start_at: iso(today, 19 * 60),
      client_id: waitClient.id,
      status: "waiting",
      last_name: waitClient.last_name,
      first_name: waitClient.first_name,
      phone: waitClient.phone,
    },
    {
      id: 2,
      court_id: "line24-1",
      branch_id: "line24",
      start_at: iso(addDays(today, 1), 18 * 60),
      client_id: clients[9]!.id,
      status: "waiting",
      last_name: clients[9]!.last_name,
      first_name: clients[9]!.first_name,
      phone: clients[9]!.phone,
    },
  ];

  return {
    clients,
    bookings,
    tournaments,
    players,
    matches: [],
    leads,
    waitlist,
    calls: [
      { id: "call-1", provider: "mango", phone: clients[0]!.phone, client_id: 1, client_name: clientName(clients[0]!), outcome: "booked", created_at: iso(today, 11 * 60) },
      { id: "call-2", provider: "uis", phone: clients[4]!.phone, client_id: clients[4]!.id, client_name: clientName(clients[4]!), outcome: "callback", created_at: iso(today, 13 * 60) },
      { id: "call-3", provider: "mts", phone: "+79000000999", client_id: null, client_name: null, outcome: "incoming", created_at: iso(today, 15 * 60) },
    ],
    notifications: [
      { id: "nt-1", channel: "telegram", template: "confirm", recipient: clients[0]!.phone, body: `${clients[0]!.first_name}, бронь корта подтверждена.`, status: "preview" },
      { id: "nt-2", channel: "sms", template: "reminder", recipient: clients[1]!.phone, body: `${clients[1]!.first_name}, через 3 часа у вас корт.`, status: "preview" },
      { id: "nt-3", channel: "whatsapp", template: "invite", recipient: clients[2]!.phone, body: `${clients[2]!.first_name}, есть место на турнир.`, status: "preview" },
    ],
    audit: [
      { id: "au-1", entity: "booking", entity_id: "bk-1", action: "create", created_at: iso(today, 9 * 60), actor: "Демо" },
      { id: "au-2", entity: "booking", entity_id: "bk-2", action: "pay", created_at: iso(today, 10 * 60), actor: "Демо" },
      { id: "au-3", entity: "booking", entity_id: "bk-3", action: "move", created_at: iso(today, 12 * 60), actor: "Демо" },
    ],
    access: [
      { email: "owner@example.com", role: "owner", display_name: "Владелец Пример" },
      { email: "manager@example.com", role: "manager", display_name: "Управляющий Пример" },
      { email: "admin@example.com", role: "admin", display_name: "Администратор Пример" },
    ],
    cash: {
      id: "demo-shift",
      branch_id: "komarova",
      opened_by: "demo",
      opened_at: iso(today, 8 * 60),
      closed_at: null,
      cash_open: 5000,
      cash_total: 4200,
      card_total: 2800,
      sbp_total: 1500,
    },
    memberships: [
      { id: "mb-1", client_id: 1, kind: "hours", title: "Пакет 10 часов", hours_left: 6, balance: 0, status: "active", last_name: clients[0]!.last_name, first_name: clients[0]!.first_name },
    ],
    trashClients: [],
    trashBookings: [],
    undo: null,
  };
}

export function meta() {
  return { today: todayOmsk(), branches: BRANCHES, courts: COURTS, trainers: TRAINERS };
}

export function courtsFor(branch: string) {
  return branch === "all" ? COURTS : COURTS.filter((c) => c.branch_id === branch);
}

export function bookingsOn(date: string, branch: string) {
  return getStore().bookings.filter((b) => b.status !== "cancelled" && dateOf(b.start_at) === date && (branch === "all" || b.branch_id === branch));
}

export function findClient(id: number) {
  return getStore().clients.find((c) => c.id === id && !c.deleted_at) ?? null;
}

export function searchClients(q: string, segment: string, page: number, limit: number) {
  const needle = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  let rows = getStore().clients.filter((c) => !c.deleted_at);
  if (segment) rows = rows.filter((c) => c.segment === segment);
  if (needle) {
    rows = rows.filter((c) => {
      const name = `${c.last_name} ${c.first_name} ${c.patronymic}`.toLowerCase();
      return name.includes(needle) || c.phone.includes(needle) || (digits.length >= 3 && c.phone.includes(digits.slice(-10)));
    });
  }
  rows = [...rows].sort((a, b) => a.last_name.localeCompare(b.last_name, "ru") || a.first_name.localeCompare(b.first_name, "ru"));
  const start = (page - 1) * limit;
  return { total: rows.length, page, limit, rows: rows.slice(start, start + limit), canSeeLtv: true };
}

export function rankCandidates(tournamentId: string, strategy: ScoreStrategy) {
  const t = getStore().tournaments.find((row) => row.id === tournamentId);
  if (!t) return null;
  const taken = new Set(getStore().players.filter((p) => p.tournament_id === t.id && p.status !== "cancelled").map((p) => p.client_id));
  const parts = omskParts(new Date(t.start_at));
  const ranked = getStore()
    .clients.filter((c) => !c.deleted_at && !taken.has(c.id))
    .map((c) => {
      const input: ClientScoreInput = c;
      const scored = scoreClient(input, { branch_id: t.branch_id, weekday: parts.weekday, hour: parts.hour, skill_min: t.skill_min, skill_max: t.skill_max }, new Date(), strategy);
      return scored ? { ...c, ...scored } : null;
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .filter((c) => (strategy === "attendance" ? c.probability >= 70 : true))
    .sort((a, b) => b.probability - a.probability || b.avg_check - a.avg_check)
    .slice(0, 40);
  const filled = getStore().players.filter((p) => p.tournament_id === t.id && p.status === "confirmed").length;
  return { candidates: ranked, filled, capacity: t.capacity, strategy, canSeeLtv: true };
}

export function suggest(branch: string) {
  const today = todayOmsk();
  const clients = getStore().clients;
  let best: null | { date: string; hour: number; skillMin: number; skillMax: number; expected: number; freeCourts: number } = null;
  const levels = [
    [2.5, 3.5],
    [3, 4],
    [3.5, 4.5],
  ] as const;
  for (let day = 1; day <= 10; day++) {
    const date = addDays(today, day);
    const weekday = weekdayOf(date);
    for (const hour of [18, 19]) {
      for (const [skillMin, skillMax] of levels) {
        let expected = 0;
        for (let i = 0; i < clients.length; i += 3) {
          const client = clients[i]!;
          const scored = scoreClient(client, { branch_id: branch, weekday, hour, skill_min: skillMin, skill_max: skillMax });
          if (scored && scored.probability >= 55) expected += scored.probability / 100;
        }
        expected *= 3;
        const score = expected;
        if (!best || score > best.expected) best = { date, hour, skillMin, skillMax, expected, freeCourts: 4 };
      }
    }
  }
  if (!best) return null;
  const weekday = weekdayOf(best.date);
  const ranked = clients
    .map((client) => {
      const scored = scoreClient(client, { branch_id: branch, weekday, hour: best!.hour, skill_min: best!.skillMin, skill_max: best!.skillMax });
      return scored ? { id: client.id, name: `${client.last_name} ${client.first_name}`, phone: client.phone, probability: scored.probability, reason: scored.reason } : null;
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => b.probability - a.probability);
  return {
    branch,
    date: best.date,
    time: `${String(best.hour).padStart(2, "0")}:00`,
    hours: 3,
    skillMin: best.skillMin,
    skillMax: best.skillMax,
    predicted: Math.max(8, Math.min(20, Math.round(best.expected))),
    capacity: 20,
    freeCourts: best.freeCourts,
    opportunity: 33600,
    callList: ranked.slice(0, 20),
  };
}

export function dayPlan() {
  const s = getStore();
  const today = todayOmsk();
  const items: { id: string; kind: string; title: string; detail: string; action: string; payload: Record<string, string | number | null> }[] = [];
  for (const lead of s.leads.filter((l) => l.status === "new").slice(0, 4)) {
    items.push({
      id: `lead-${lead.id}`,
      kind: "lead",
      title: lead.name,
      detail: `Заявка с сайта · ${lead.phone} · ${lead.comment}`,
      action: "Подтвердить",
      payload: { leadId: lead.id, name: lead.name, phone: lead.phone, branchId: lead.branch_id, preferredAt: lead.preferred_at, comment: lead.comment, source: lead.source },
    });
  }
  for (const b of s.bookings.filter((row) => row.start_at.slice(0, 10) === today && row.payment_status === "debt" && row.type !== "tournament").slice(0, 4)) {
    items.push({
      id: `pay-${b.id}`,
      kind: "unpaid",
      title: b.client_name || b.title,
      detail: `Не оплачено · ${b.start_at.slice(11, 16)} · ${b.price} ₽`,
      action: "Отметить оплату",
      payload: { bookingId: b.id },
    });
  }
  const open = s.tournaments.find((t) => t.status === "open");
  if (open) {
    const ranked = rankCandidates(open.id, "balance");
    for (const person of ranked?.candidates.slice(0, 3) ?? []) {
      items.push({
        id: `call-${open.id}-${person.id}`,
        kind: "call",
        title: `${person.last_name} ${person.first_name}`,
        detail: `${open.name} · ${person.reason}`,
        action: "Записать",
        payload: { tournamentId: open.id, clientId: person.id },
      });
    }
  }
  for (const row of s.waitlist.filter((w) => w.status === "waiting").slice(0, 3)) {
    items.push({
      id: `wait-${row.id}`,
      kind: "waitlist",
      title: `${row.last_name} ${row.first_name}`,
      detail: `Слот в листе ожидания · ${row.start_at.slice(0, 16).replace("T", " ")} · ${row.phone}`,
      action: "Предложить слот",
      payload: { waitId: row.id, clientId: row.client_id, phone: row.phone },
    });
  }
  const md = today.slice(5);
  for (const person of s.clients.filter((c) => c.birthday.slice(5) === md).slice(0, 3)) {
    items.push({
      id: `bd-${person.id}`,
      kind: "birthday",
      title: `${person.last_name} ${person.first_name}`,
      detail: `День рождения · ${person.phone}`,
      action: "Открыть карточку",
      payload: { clientId: person.id },
    });
  }
  for (const person of s.clients.filter((c) => c.segment === "sleeping").slice(0, 2)) {
    items.push({
      id: `churn-${person.id}`,
      kind: "churn",
      title: `${person.last_name} ${person.first_name}`,
      detail: `Давно не был · ${person.phone}`,
      action: "Открыть карточку",
      payload: { clientId: person.id },
    });
  }
  return { today, items };
}

export function finance() {
  const today = todayOmsk();
  return {
    today,
    totals: { today: 18600, week: 92400, month: 310000 },
    byBranch: [
      { branch_id: "komarova", amount: 180000 },
      { branch_id: "line24", amount: 130000 },
    ],
    byKind: [
      { kind: "rental", amount: 210000 },
      { kind: "training", amount: 70000 },
      { kind: "tournament", amount: 30000 },
    ],
    statuses: [
      { payment_status: "paid", n: 86, amount: 248000 },
      { payment_status: "debt", n: 9, amount: 21400 },
    ],
    occupancy: [
      { branch_id: "komarova", bookedHours: 28, capacityHours: 102, pct: 27 },
      { branch_id: "line24", bookedHours: 22, capacityHours: 102, pct: 22 },
    ],
    cashShift: 15000,
  };
}

export function reports() {
  const today = todayOmsk();
  const heat = [];
  for (let dow = 0; dow <= 6; dow++) {
    for (const hour of [10, 12, 16, 18, 19, 20]) {
      heat.push({ dow, hour, court_id: "komarova-1", n: hour >= 18 ? 4 : 2, revenue: hour >= 18 ? 11200 : 4000 });
    }
  }
  return {
    from: addDays(today, -6),
    to: today,
    heat,
    revenue: [
      { kind: "rental", branch_id: "komarova", amount: 42000 },
      { kind: "training", branch_id: "line24", amount: 18000 },
      { kind: "tournament", branch_id: "komarova", amount: 9000 },
    ],
    coaches: [
      { id: "demo-tr-1", name: "Тренер Пример", sessions: 8, hours: 12, revenue: 22400, mode: "percent", rate: 30 },
      { id: "demo-tr-2", name: "Тренер Образец", sessions: 5, hours: 7, revenue: 14000, mode: "percent", rate: 30 },
    ],
    cohorts: [
      { segment: "regular", n: 420, risk: 36 },
      { segment: "newbie", n: 280, risk: 18 },
      { segment: "frequent", n: 190, risk: 8 },
      { segment: "sleeping", n: 140, risk: 54 },
    ],
    canSeeFinance: true,
    canSeePay: true,
    canEditRates: true,
  };
}

export function staff() {
  const today = todayOmsk();
  return {
    today,
    staff: [
      { id: "demo-tr-1", name: "Тренер Пример", role: "Тренер", branch_id: "komarova", phone: "+7 900 000-00-01", trainer_id: "demo-tr-1", specialization: "Учебная группа", branch_scope: "komarova", photo_url: null },
      { id: "demo-tr-2", name: "Тренер Образец", role: "Тренер", branch_id: "line24", phone: "+7 900 000-00-02", trainer_id: "demo-tr-2", specialization: "Учебная группа", branch_scope: "line24", photo_url: null },
      { id: "demo-mgr-1", name: "Управляющий Пример", role: "Управляющая", branch_id: "komarova", phone: "+7 900 000-00-03", trainer_id: null, specialization: null, branch_scope: null, photo_url: null },
      { id: "demo-adm-1", name: "Администратор Пример", role: "Администратор", branch_id: "line24", phone: "+7 900 000-00-04", trainer_id: null, specialization: null, branch_scope: null, photo_url: null },
    ],
    shifts: [
      { id: "demo-sh-1", staff_id: "demo-tr-1", work_date: today, start_hour: 10, end_hour: 18, branch_id: "komarova" },
      { id: "demo-sh-2", staff_id: "demo-tr-2", work_date: today, start_hour: 12, end_hour: 21, branch_id: "line24" },
      { id: "demo-sh-3", staff_id: "demo-adm-1", work_date: today, start_hour: 9, end_hour: 21, branch_id: "line24" },
    ],
    load: [
      { trainer_id: "demo-tr-1", sessions: 8, revenue: 22400 },
      { trainer_id: "demo-tr-2", sessions: 5, revenue: 14000 },
    ],
    canSeePay: true,
  };
}

export { iso, clientName };
