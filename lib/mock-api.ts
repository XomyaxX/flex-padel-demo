import { naturalLevels } from "./league";
import { offerFor } from "./rec-copy";
import { seasonFromDate } from "./season";
import { quote } from "./pricing";
import { addDays, dateOf, minutesOf, omskParts, todayOmsk } from "./time";
import {
  bookingsOn,
  clientName,
  courtsFor,
  dayPlan,
  finance,
  findClient,
  getStore,
  iso,
  meta,
  rankCandidates,
  reports,
  searchClients,
  staff,
  suggest,
  type DemoClient,
} from "./mock-store";
import type { Booking } from "./types";

type Result = { status: number; body: unknown };

function ok(body: unknown, status = 200): Result {
  return { status, body };
}

function fail(error: string, status = 400): Result {
  return { status, body: { error } };
}

function json(result: Result) {
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "content-type": "application/json" },
  });
}

function pathOf(url: string) {
  const parsed = new URL(url, "https://demo.local");
  return { path: parsed.pathname.replace(/\/$/, "") || "/", query: parsed.searchParams };
}

async function readBody(init?: RequestInit) {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function conflict(courtId: string, startAt: string, endAt: string, ignore?: string) {
  const start = Date.parse(startAt);
  const end = Date.parse(endAt);
  return getStore().bookings.some(
    (b) => b.id !== ignore && b.court_id === courtId && b.status !== "cancelled" && Date.parse(b.start_at) < end && Date.parse(b.end_at) > start,
  );
}

function note(action: string, entity: string, id: string) {
  getStore().audit.unshift({
    id: `au-${Date.now()}`,
    entity,
    entity_id: id,
    action,
    created_at: new Date().toISOString(),
    actor: "Демо",
  });
}

function handle(method: string, url: string, body: Record<string, unknown>): Result {
  const { path, query } = pathOf(url);
  const s = getStore();

  if (path === "/api/me") {
    return ok({
      role: "owner",
      roleLabel: "Владелец",
      canSeeFinance: true,
      canSeeAudit: true,
      canManageAccess: true,
      canSeePay: true,
      demo: false,
    });
  }
  if (path === "/api/meta") return ok(meta());
  if (path === "/api/schedule") {
    const date = query.get("date") || todayOmsk();
    const branch = query.get("branch") || "komarova";
    return ok({ date, branch, bookings: bookingsOn(date, branch), courts: courtsFor(branch) });
  }
  if (path === "/api/clients" && method === "GET") {
    const page = Math.max(1, Number(query.get("page") || 1));
    const limit = Math.min(50, Math.max(8, Number(query.get("limit") || 30)));
    return ok(searchClients(query.get("q") || "", query.get("segment") || "", page, limit));
  }
  if (path === "/api/search") {
    const q = (query.get("q") || "").trim().toLowerCase();
    if (!q) return ok({ clients: [], bookings: [], tournaments: [] });
    const clients = s.clients.filter((c) => !c.deleted_at && (`${c.last_name} ${c.first_name}`.toLowerCase().includes(q) || c.phone.includes(q))).slice(0, 8);
    const bookings = s.bookings.filter((b) => b.status !== "cancelled" && (`${b.title} ${b.client_name ?? ""}`.toLowerCase().includes(q) || (b.client_phone ?? "").includes(q))).slice(0, 6);
    const tournaments = s.tournaments.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 5);
    return ok({ clients, bookings, tournaments });
  }
  if (path === "/api/day-plan" && method === "GET") return ok(dayPlan());
  if (path === "/api/day-plan" && method === "POST") {
    const row = s.waitlist.find((w) => w.id === Number(body.waitId));
    if (row) row.status = "offered";
    return ok({ ok: true });
  }
  if (path === "/api/leads" && method === "GET") return ok({ rows: s.leads });
  if (path === "/api/leads" && method === "PATCH") {
    const lead = s.leads.find((l) => l.id === body.id);
    if (lead) lead.status = String(body.status ?? lead.status);
    return ok({ ok: true });
  }
  if (path === "/api/finance") return ok(finance());
  if (path === "/api/reports" && method === "GET") return ok(reports());
  if (path === "/api/reports" && method === "PATCH") return ok({ ok: true });
  if (path === "/api/staff") return ok(staff());
  if (path === "/api/cash" && method === "GET") {
    return ok({
      shift: s.cash && !s.cash.closed_at ? s.cash : null,
      ops: [],
      memberships: s.memberships,
      prices: { racket: 300, balls1: 100, balls2: 600, balls3: 1000, cannon: 500 },
    });
  }
  if (path === "/api/cash" && method === "POST") {
    if (body.action === "open") {
      if (s.cash && !s.cash.closed_at) return fail("Смена уже открыта");
      s.cash = {
        id: `shift-${Date.now()}`,
        branch_id: "komarova",
        opened_by: "demo",
        opened_at: new Date().toISOString(),
        closed_at: null,
        cash_open: Number(body.cashOpen ?? 0),
        cash_total: 0,
        card_total: 0,
        sbp_total: 0,
      };
      return ok({ id: s.cash.id });
    }
    if (body.action === "provider") {
      return ok({ provider: body.provider, amount: body.amount, status: "stub", message: "Учебный режим, деньги не списываются" });
    }
    if (!s.cash || s.cash.closed_at) return fail("Сначала откройте смену");
    if (body.action === "sale") {
      const amount = Number(body.amount ?? 0);
      if (body.method === "card") s.cash.card_total += amount;
      else if (body.method === "sbp") s.cash.sbp_total += amount;
      else s.cash.cash_total += amount;
      return ok({ ok: true });
    }
    if (body.action === "membership") {
      const client = findClient(Number(body.clientId));
      if (!client) return fail("Клиент не найден", 404);
      s.memberships.unshift({
        id: `mb-${Date.now()}`,
        client_id: client.id,
        kind: String(body.kind ?? "hours"),
        title: String(body.title ?? "Пакет"),
        hours_left: Number(body.hours ?? 0),
        balance: Number(body.balance ?? 0),
        status: "active",
        last_name: client.last_name,
        first_name: client.first_name,
      });
      return ok({ ok: true });
    }
    if (body.action === "close") {
      const expected = s.cash.cash_open + s.cash.cash_total;
      const counted = Number(body.cashClose ?? 0);
      s.cash.closed_at = new Date().toISOString();
      return ok({ ok: true, expected, counted, delta: counted - expected, card: s.cash.card_total, sbp: s.cash.sbp_total, note: counted === expected ? "" : `Расхождение ${counted - expected} ₽` });
    }
    return fail("Неизвестное действие");
  }
  if (path === "/api/pbx" && method === "GET") {
    const queue = [
      ...s.players.filter((p) => p.status === "confirmed").slice(0, 6).map((p) => ({
        id: p.client_id,
        last_name: p.last_name,
        first_name: p.first_name,
        phone: p.phone,
        kind: "tournament",
        title: s.tournaments.find((t) => t.id === p.tournament_id)?.name ?? "Турнир",
      })),
      ...s.waitlist.filter((w) => w.status === "waiting").map((w) => ({
        id: w.id,
        last_name: w.last_name,
        first_name: w.first_name,
        phone: w.phone,
        kind: "waitlist",
        title: w.court_id,
      })),
    ];
    return ok({ calls: s.calls, queue });
  }
  if (path === "/api/pbx" && method === "POST") {
    const payload = (body.payload ?? body) as { from?: string };
    const phone = String(payload.from ?? "+79031000001");
    const client = s.clients.find((c) => c.phone === phone) ?? s.clients[0]!;
    const id = `call-${Date.now()}`;
    s.calls.unshift({ id, provider: String(body.provider ?? "mango"), phone: client.phone, client_id: client.id, client_name: clientName(client), outcome: "incoming", created_at: new Date().toISOString() });
    const free = courtsFor(client.preferred_branch).filter((court) => !conflict(court.id, iso(todayOmsk(), 18 * 60), iso(todayOmsk(), 19 * 60))).slice(0, 3);
    return ok({
      callId: id,
      client,
      slots: free.map((court) => ({ courtId: court.id, courtName: court.name, startMin: 18 * 60, endMin: 19 * 60 })),
      tournaments: s.tournaments.slice(0, 3).map((t) => ({ id: t.id, name: t.name, probability: 70 })),
      branchId: client.preferred_branch,
      date: todayOmsk(),
      clickToCall: "stub",
    });
  }
  if (path === "/api/pbx" && method === "PATCH") {
    const call = s.calls.find((c) => c.id === body.callId);
    if (call) call.outcome = String(body.outcome ?? "note");
    return ok({ ok: true });
  }
  if (path === "/api/waitlist" && method === "GET") return ok({ rows: s.waitlist.filter((w) => w.status === "waiting") });
  if (path === "/api/waitlist" && method === "POST") {
    const client = findClient(Number(body.clientId));
    if (!client) return fail("Клиент не найден", 404);
    s.waitlist.push({
      id: Date.now(),
      court_id: String(body.courtId),
      branch_id: String(body.branchId),
      start_at: String(body.startAt),
      client_id: client.id,
      status: "waiting",
      last_name: client.last_name,
      first_name: client.first_name,
      phone: client.phone,
    });
    return ok({ ok: true });
  }
  if (path === "/api/notify" && method === "GET") return ok({ rows: s.notifications, channels: ["telegram", "sms", "whatsapp"] });
  if (path === "/api/notify" && method === "POST") {
    const text = `${body.name ?? "Клиент"}, сообщение подготовлено в демо.`;
    s.notifications.unshift({ id: `nt-${Date.now()}`, channel: String(body.channel ?? "telegram"), template: String(body.template ?? "confirm"), recipient: String(body.recipient ?? ""), body: text, status: "preview" });
    return ok({ body: text, note: "Канал в учебном режиме, сообщение не отправлено" });
  }
  if (path === "/api/trash") return ok({ clients: s.trashClients, bookings: s.trashBookings });
  if (path === "/api/audit") return ok({ rows: s.audit });
  if (path === "/api/access" && method === "GET") return ok({ rows: s.access, demoOpen: true, realClients: false });
  if (path === "/api/access" && method === "POST") {
    if (body.email) s.access.push({ email: String(body.email), role: String(body.role ?? "admin"), display_name: String(body.displayName ?? body.email) });
    return ok({ ok: true });
  }
  if (path === "/api/undo") {
    s.undo?.();
    s.undo = null;
    return ok({ ok: true });
  }
  if (path === "/api/backup") return ok({ demo: true, note: "Выдуманный снимок, реальных данных нет", clients: 3000 });
  if (path === "/api/quote") return ok(quote(body as never));
  if (path === "/api/book-flow" && method === "GET") {
    const branch = query.get("branch") === "line24" ? "line24" : "komarova";
    const date = query.get("date") || todayOmsk();
    const duration = Number(query.get("duration") || 60);
    const slots = [];
    for (let min = 10 * 60; min <= 21 * 60; min += 60) {
      const court = courtsFor(branch).find((c) => !conflict(c.id, iso(date, min), iso(date, min + duration)));
      if (!court) continue;
      slots.push({
        startMin: min,
        endMin: min + duration,
        courtId: court.id,
        courtName: court.name,
        price: quote({ date, startMin: min, endMin: min + duration, courts: 1 }).total,
      });
    }
    const place = meta().branches.find((b) => b.id === branch);
    return ok({ branch: { id: branch, name: place?.name ?? branch, address: place?.address ?? "" }, slots });
  }
  if (path === "/api/book-flow" && method === "POST") {
    s.leads.unshift({
      id: `lead-${Date.now()}`,
      name: String(body.name ?? "Гость"),
      phone: String(body.phone ?? ""),
      branch_id: String(body.branchId ?? "komarova"),
      preferred_at: iso(String(body.date ?? todayOmsk()), Number(body.startMin ?? 18 * 60)),
      comment: "Заявка из прототипа записи",
      source: "site-prototype",
      status: "new",
    });
    return ok({ ok: true, leadId: s.leads[0]!.id });
  }
  if (path === "/api/tournaments" && method === "GET") {
    return ok({
      rows: s.tournaments.map((t) => ({
        ...t,
        filled: s.players.filter((p) => p.tournament_id === t.id && p.status === "confirmed").length,
      })),
    });
  }
  if (path === "/api/tournaments/suggest") {
    const data = suggest(query.get("branch") === "line24" ? "line24" : "komarova");
    return data ? ok(data) : fail("На ближайшие две недели нет окна", 409);
  }
  if (path === "/api/tournaments" && method === "POST") {
    const id = `tn-${Date.now()}`;
    const branchId = String(body.branchId ?? "komarova");
    const courtIds = Array.isArray(body.courtIds) ? body.courtIds.map(String) : [`${branchId}-1`, `${branchId}-2`];
    const startAt = String(body.startAt);
    const endAt = String(body.endAt);
    const clashes = courtIds.filter((courtId) => conflict(courtId, startAt, endAt)).map((courtId) => ({ courtId, title: "занято" }));
    if (clashes.length) return { status: 409, body: { error: "Корты заняты", clashes } };
    s.tournaments.push({
      id,
      name: String(body.name ?? "Турнир"),
      branch_id: branchId,
      start_at: startAt,
      end_at: endAt,
      capacity: Number(body.capacity ?? 20),
      skill_min: Number(body.skillMin ?? 2.5),
      skill_max: Number(body.skillMax ?? 4.5),
      court_ids: courtIds,
      status: "open",
      entry_fee: Number(body.entryFee ?? 1500),
      format: String(body.format ?? "americano"),
    });
    for (const courtId of courtIds) {
      s.bookings.push({
        id: `bk-${id}-${courtId}`,
        court_id: courtId,
        branch_id: branchId,
        type: "tournament",
        status: "confirmed",
        start_at: startAt,
        end_at: endAt,
        client_id: null,
        trainer_id: null,
        tournament_id: id,
        title: String(body.name ?? "Турнир"),
        players: 4,
        price: 0,
        inventory: {},
        payment_status: "paid",
        source: "desk",
        notes: "",
        training_kind: null,
        tournament_name: String(body.name ?? "Турнир"),
        tournament_capacity: Number(body.capacity ?? 20),
        tournament_filled: 0,
      });
    }
    return ok({ id, courtIds });
  }
  if (path === "/api/bookings" && method === "POST") {
    const date = String(body.date ?? dateOf(String(body.startAt ?? "")));
    const startMin = Number(body.startMin ?? minutesOf(String(body.startAt)));
    const endMin = Number(body.endMin ?? startMin + 60);
    const startAt = String(body.startAt ?? iso(date, startMin));
    const endAt = String(body.endAt ?? iso(date, endMin));
    const courtId = String(body.courtId);
    if (conflict(courtId, startAt, endAt)) return fail("Конфликт: слот занят", 409);
    let client: DemoClient | null = body.clientId ? findClient(Number(body.clientId)) : null;
    if (!client && body.phone) client = s.clients.find((c) => c.phone === String(body.phone)) ?? null;
    const id = `bk-${Date.now()}`;
    const row: Booking = {
      id,
      court_id: courtId,
      branch_id: String(body.branchId ?? (courtId.startsWith("line24") ? "line24" : "komarova")),
      type: (body.type as Booking["type"]) ?? "rental",
      status: "confirmed",
      start_at: startAt,
      end_at: endAt,
      client_id: client?.id ?? null,
      trainer_id: body.trainerId ? String(body.trainerId) : null,
      tournament_id: null,
      title: client ? clientName(client) : String(body.title ?? "Частная аренда"),
      players: Number(body.players ?? 4),
      price: quote({ date: dateOf(startAt), startMin: minutesOf(startAt), endMin: minutesOf(endAt) || 24 * 60, courts: 1, type: String(body.type ?? "rental") }).total,
      inventory: (body.inventory as Record<string, number>) ?? {},
      payment_status: body.payNow ? "paid" : "debt",
      source: String(body.source ?? "desk"),
      notes: String(body.notes ?? ""),
      training_kind: body.trainingKind ? String(body.trainingKind) : null,
      client_name: client ? clientName(client) : null,
      client_phone: client?.phone ?? null,
    };
    s.bookings.push(row);
    if (body.leadId) {
      const lead = s.leads.find((l) => l.id === body.leadId);
      if (lead) lead.status = "confirmed";
    }
    note("create", "booking", id);
    return ok(row);
  }
  if (path === "/api/series" && method === "POST") {
    const created: string[] = [];
    const skipped: string[] = [];
    const weeks = Math.min(12, Math.max(1, Number(body.weeks ?? 4)));
    for (let week = 0; week < weeks; week++) {
      const date = addDays(String(body.date), week * 7);
      const startAt = iso(date, Number(body.startMin));
      const endAt = iso(date, Number(body.endMin));
      if (conflict(String(body.courtId), startAt, endAt)) skipped.push(date);
      else {
        const res = handle("POST", "/api/bookings", { ...body, date, startAt, endAt, type: "rental", title: "Еженедельная бронь" });
        if (res.status === 200) created.push(String((res.body as { id: string }).id));
        else skipped.push(date);
      }
    }
    return ok({ seriesId: `ser-${Date.now()}`, created, skipped });
  }

  const clientMatch = path.match(/^\/api\/clients\/(\d+)(?:\/(telegram-code))?$/);
  if (clientMatch) {
    const client = s.clients.find((c) => c.id === Number(clientMatch[1]));
    if (!client) return fail("Не найдено", 404);
    if (clientMatch[2] === "telegram-code") return ok({ code: "DEMO-0000" });
    if (method === "GET") {
      const mine = s.bookings.filter((b) => b.client_id === client.id);
      return ok({
        client,
        bookings: mine.filter((b) => b.start_at < new Date().toISOString()).slice(0, 20),
        upcoming: mine.filter((b) => b.status !== "cancelled" && b.start_at >= new Date().toISOString()).slice(0, 8),
        memberships: s.memberships.filter((m) => m.client_id === client.id),
        tournaments: s.players.filter((p) => p.client_id === client.id).map((p) => {
          const t = s.tournaments.find((row) => row.id === p.tournament_id);
          return { id: p.tournament_id, name: t?.name ?? p.tournament_id, start_at: t?.start_at ?? "", status: p.status };
        }),
        canSeeLtv: true,
      });
    }
    if (method === "DELETE") {
      client.deleted_at = new Date().toISOString();
      s.trashClients.unshift(client);
      return ok({ ok: true });
    }
    if (method === "PATCH") {
      if (body.action === "restore") {
        client.deleted_at = null;
        s.trashClients = s.trashClients.filter((c) => c.id !== client.id);
      }
      if (typeof body.notes === "string") client.notes = body.notes;
      if (Array.isArray(body.tags)) client.tags = body.tags.map(String);
      return ok({ ok: true });
    }
  }

  const bookingMatch = path.match(/^\/api\/bookings\/([^/]+)$/);
  if (bookingMatch) {
    const row = s.bookings.find((b) => b.id === bookingMatch[1]);
    if (!row) return fail("Не найдено", 404);
    if (method === "GET") return ok(row);
    if (method === "PATCH") {
      if (body.action === "move") {
        const startAt = String(body.startAt);
        const endAt = String(body.endAt);
        const courtId = String(body.courtId ?? row.court_id);
        if (conflict(courtId, startAt, endAt, row.id)) return fail("Конфликт: слот занят", 409);
        const prev = { ...row };
        s.undo = () => Object.assign(row, prev);
        row.court_id = courtId;
        row.branch_id = courtId.startsWith("line24") ? "line24" : "komarova";
        row.start_at = startAt;
        row.end_at = endAt;
        row.price = quote({ date: dateOf(startAt), startMin: minutesOf(startAt), endMin: minutesOf(endAt) || 24 * 60, courts: 1, type: row.type }).total;
        note("move", "booking", row.id);
        return ok({ ok: true });
      }
      if (body.action === "extend") {
        const end = new Date(row.end_at);
        end.setMinutes(end.getMinutes() + 60);
        const endAt = end.toISOString();
        if (conflict(row.court_id, row.start_at, endAt, row.id)) return fail("Нельзя продлить: следующий час занят", 409);
        row.end_at = iso(dateOf(row.start_at), minutesOf(row.end_at) + 60);
        note("extend", "booking", row.id);
        return ok({ ok: true, price: row.price });
      }
      if (body.action === "pay") {
        row.payment_status = "paid";
        note("pay", "booking", row.id);
        return ok({ ok: true });
      }
      if (body.action === "delete" || body.action === "cancel") {
        row.status = "cancelled";
        if (body.action === "delete") s.trashBookings.unshift(row);
        note(String(body.action), "booking", row.id);
        return ok({ ok: true, policy: { message: "Бронь снята в демо." }, fee: 0 });
      }
      if (body.action === "restore") {
        row.status = "confirmed";
        s.trashBookings = s.trashBookings.filter((b) => b.id !== row.id);
        return ok({ ok: true });
      }
      if (body.action === "inventory") {
        row.inventory = (body.inventory as Record<string, number>) ?? {};
        return ok({ ok: true, price: row.price });
      }
      return fail("Неизвестное действие");
    }
  }

  const tourMatch = path.match(/^\/api\/tournaments\/([^/]+)(?:\/(candidates|call|draw|score))?$/);
  if (tourMatch) {
    const t = s.tournaments.find((row) => row.id === tourMatch[1]);
    if (!t) return fail("Не найдено", 404);
    const sub = tourMatch[2];
    if (!sub && method === "GET") {
      const players = s.players.filter((p) => p.tournament_id === t.id);
      return ok({ tournament: t, players, filled: players.filter((p) => p.status === "confirmed").length });
    }
    if (!sub && method === "PATCH") {
      if (body.action === "cancel") {
        t.status = "cancelled";
        for (const b of s.bookings.filter((row) => row.tournament_id === t.id)) b.status = "cancelled";
        return ok({ ok: true, freed: t.court_ids.length, offers: [] });
      }
      if (body.startAt) t.start_at = String(body.startAt);
      if (body.endAt) t.end_at = String(body.endAt);
      if (Array.isArray(body.courtIds)) t.court_ids = body.courtIds.map(String);
      for (const b of s.bookings.filter((row) => row.tournament_id === t.id)) {
        b.start_at = t.start_at;
        b.end_at = t.end_at;
      }
      return ok({ ok: true });
    }
    if (sub === "candidates") {
      const strategy = query.get("strategy");
      const ranked = rankCandidates(t.id, strategy === "attendance" || strategy === "vip" || strategy === "balance" ? strategy : "balance");
      return ranked ? ok(ranked) : fail("Не найдено", 404);
    }
    if (sub === "call" && method === "POST") {
      const client = findClient(Number(body.clientId));
      if (!client) return fail("Клиент не найден", 404);
      client.last_called_at = new Date().toISOString();
      const outcome = String(body.outcome ?? "");
      const existing = s.players.find((p) => p.tournament_id === t.id && p.client_id === client.id);
      if (outcome === "booked") {
        if (existing) existing.status = "confirmed";
        else s.players.push({ tournament_id: t.id, client_id: client.id, status: "confirmed", payment_status: "debt", last_name: client.last_name, first_name: client.first_name, phone: client.phone, skill: client.skill });
      }
      if (outcome === "paid" && existing) existing.payment_status = "paid";
      if (outcome === "cancel" && existing) existing.status = "cancelled";
      const filled = s.players.filter((p) => p.tournament_id === t.id && p.status === "confirmed").length;
      return ok({ ok: true, filled });
    }
    if (sub === "draw" && method === "GET") {
      const matches = s.matches.filter((m) => m.tournament_id === t.id);
      return ok({ matches, standings: standingsOf(t.id) });
    }
    if (sub === "draw" && method === "POST") {
      const players = s.players.filter((p) => p.tournament_id === t.id && p.status === "confirmed");
      if (players.length < 4) return fail("Для сетки нужно хотя бы 4 подтверждённых игрока");
      s.matches = s.matches.filter((m) => m.tournament_id !== t.id);
      for (let i = 0; i + 1 < players.length; i += 2) {
        const a = players[i]!;
        const b = players[i + 1]!;
        s.matches.push({
          id: `mt-${t.id}-${i}`,
          tournament_id: t.id,
          round_no: 1,
          court_id: t.court_ids[i % t.court_ids.length] ?? null,
          side_a: `${a.last_name} ${a.first_name}`,
          side_b: `${b.last_name} ${b.first_name}`,
          score_a: null,
          score_b: null,
          status: "scheduled",
        });
      }
      return ok({ matches: s.matches.filter((m) => m.tournament_id === t.id) });
    }
    if (sub === "score" && method === "POST") {
      const match = s.matches.find((m) => m.id === body.matchId);
      if (match) {
        match.score_a = Number(body.scoreA ?? 0);
        match.score_b = Number(body.scoreB ?? 0);
        match.status = "done";
      }
      return ok({ ok: true });
    }
  }

  if (path === "/api/league" || path.startsWith("/api/league")) return leagueApi(method, query, body);
  if (path === "/api/recommendations") return recApi(method, body);
  if (path === "/api/recommendation-rules") return recRules(method, body);
  if (path === "/api/recommendation-metrics") return recMetrics();
  if (path === "/api/llm") return ok({ configured: false, model: "шаблон", baseHost: "", lastError: "", fallback: "Ключ не задан, тексты собраны по шаблону." });

  if (path.startsWith("/api/integrations/") || path === "/api/v1/keys" || path === "/api/import") {
    if (path === "/api/v1/keys") return ok({ token: "demo-key-not-a-secret", note: "Учебный ключ, никуда не отправляется." });
    if (path === "/api/import") return ok({ mapping: {}, report: { total: 0, create: 0, merge: 0, visits: 0, duplicates: 0, invalid: 0 } });
    if (path.endsWith("simulate-site")) {
      s.leads.unshift({ id: `lead-${Date.now()}`, name: "Гость с сайта", phone: "+79000000031", branch_id: "komarova", preferred_at: iso(todayOmsk(), 19 * 60), comment: "Симуляция сайта", source: "site", status: "new" });
      return ok({ ok: true, message: "Учебная заявка добавлена" });
    }
    if (path.endsWith("simulate-telegram")) return ok({ reply: "Учебный ответ бота. Сообщение никуда не ушло.", bookings: s.bookings.filter((b) => b.client_id === 1).slice(0, 1).map((b) => ({ id: b.id })) });
    return ok({ ok: true, message: "Учебная симуляция, внешние системы не вызываются" });
  }

  return fail(`Нет обработчика ${method} ${path}`, 404);
}

type LeaguePlayer = { clientId: number; name: string; initials: string; level: number; division: string; points: number; matches: number; calibrated: boolean; trend: number; streak: number };
const LEVELS: Record<string, number[]> = {
  bronze: [1.7, 1.8, 1.9, 2.0, 2.0, 2.1, 2.1, 2.2, 2.2, 2.3, 2.3, 2.3, 2.4, 2.4, 2.4, 2.4],
  silver: [2.5, 2.6, 2.6, 2.7, 2.7, 2.8, 2.8, 2.9, 2.9, 3.0, 3.0, 3.1, 3.2, 3.2, 3.3, 3.4],
  gold: [3.5, 3.6, 3.7, 3.8, 3.9, 4.0, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.6, 4.7, 4.8, 4.9],
  elite: [5.0, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 6.0, 6.1, 6.2, 6.3, 6.4, 6.6],
};
function shortClient(id: number) {
  const client = getStore().clients.find((row) => row.id === id) ?? getStore().clients[0]!;
  return { name: `${client.first_name} ${client.last_name.slice(0, 1)}.`, initials: `${client.first_name.slice(0, 1)}${client.last_name.slice(0, 1)}` };
}
const LEAGUE: { players: LeaguePlayer[]; matches: { id: string; score: string; status: string; a: string; b: string }[] } = {
  players: (["bronze", "silver", "gold", "elite"] as const).flatMap((division, divisionIndex) =>
    naturalLevels(LEVELS[division]!, divisionIndex + 1).map((level, index) => {
      const clientId = divisionIndex * 16 + index + 1;
      const who = shortClient(clientId);
      return { clientId, name: who.name, initials: who.initials, level, division, points: 48 - index * 2, matches: 8 + (index % 9), calibrated: index % 5 !== 0, trend: index % 3 === 0 ? -1 : 1, streak: index % 4 === 0 ? 3 : 0 };
    }),
  ),
  matches: [
    { id: "dm-1", score: "6-4 6-3", status: "pending", a: shortClient(17).name, b: shortClient(19).name },
    { id: "dm-2", score: "6-0 6-0", status: "disputed", a: shortClient(21).name, b: shortClient(23).name },
  ],
};
const REC_TYPES = ["usual_slot", "cheap_window", "partner", "league_match", "tournament", "coach", "rental", "membership", "birthday", "spa", "friend", "winback"];
const REC_LABELS = ["Привычное время", "Дешёвое окно", "Партнёр по уровню", "Матч для повышения", "Приглашение на турнир", "Тренировка", "Аренда", "Абонемент", "День рождения −25%", "SPA на 3 часа", "Приведи друга", "Вернуть клиента"];
const REC_REASONS = [
  "Играет по вт и чт 19:00, 11 визитов за 2 месяца; слот вт 19:00 Корт 3 свободен",
  "Обычно берёт вечер, но дважды приходил в будни днём; окно 22:30–23:30 дешевле на 800 ₽",
  "Уровень рядом, ищет пару на субботу; свободный партнёр уже есть в этом дивизионе",
  "До зоны повышения 4 очка, в дивизионе есть соперник с близким уровнем",
  "Уровень подходит под микст в субботу, прошлый турнир закрыл в четвертьфинале",
  "После трёх поражений подряд уровень просел; группа в среду 18:00 ещё набирается",
  "В прошлый визит брал ракетку напрокат, бронь на пятницу 20:00 уже стоит",
  "За 2 месяца 9 оплат по разовому тарифу; пакет 10 часов выходит дешевле примерно на 4 200 ₽",
  "День рождения через 6 дней, прошлый год брал корт; скидка 25% на бронь",
  "После турнира в воскресенье можно добавить 3 часа SPA, слот после 16:00 свободен",
  "Приходит один, в анкете отметил, что ищет компанию; бонус за друга ещё не использован",
  "Последний визит 46 дней назад, раньше играл раз в неделю по четвергам",
];
const REC_OFFERS = [
  { slot: "вт 19:00", court: "Корт 3, Комарова", price: "2 800 ₽" },
  { slot: "сегодня 22:30", court: "Корт 1, 24-я линия", price: "2 000 ₽" },
  { slot: "сб 11:00", court: "Корт 2, Комарова", price: "открытый матч" },
  { slot: "чт 20:00", court: "Корт 4, Комарова", price: "матч лиги" },
  { slot: "сб 10:00", court: "Комарова", price: "1 500 ₽" },
  { slot: "ср 18:00", court: "группа, Комарова", price: "1 200 ₽" },
  { slot: "пт 20:00", court: "Корт 5, 24-я линия", price: "400 ₽" },
  { slot: "пакет 10 часов", court: "оба филиала", price: "24 000 ₽" },
  { slot: "на этой неделе", court: "любой корт", price: "−25%" },
  { slot: "вс 16:00", court: "SPA, Комарова", price: "входит в визит" },
  { slot: "следующая бронь", court: "любой корт", price: "час в подарок" },
  { slot: "чт 19:00", court: "Корт 2, Комарова", price: "2 800 ₽" },
];
const RECS = REC_LABELS.flatMap((label, typeIndex) => [0, 1].map((nth) => {
  const index = typeIndex * 2 + nth;
  const clientId = index + 3;
  const who = shortClient(clientId);
  const client = getStore().clients.find((row) => row.id === clientId) ?? getStore().clients[0]!;
  const copy = offerFor(REC_TYPES[typeIndex] as Parameters<typeof offerFor>[0], client, todayOmsk());
  return {
    id: `demo-rec-${index + 1}`,
    clientName: who.name,
    initials: who.initials,
    type: REC_TYPES[typeIndex],
    typeLabel: label,
    reason: copy.reason,
    score: 74 + (index % 20),
    channel: index % 3 === 0 ? "app" : index % 3 === 1 ? "telegram" : "sms",
    status: ["draft", "draft", "approved", "auto", "sent", "shown", "clicked", "booked"][index % 8]!,
    payload: copy.payload,
    preview: copy.reason,
    prevStatus: "",
  };
}));
const RULES = REC_LABELS.map((label, index) => ({ type: REC_TYPES[index], label, autoApprove: index % 3 === 0, weeklyCap: 3 }));

function leagueApi(method: string, query: URLSearchParams, body: Record<string, unknown>): Result {
  if (method === "GET" && query.get("clientId")) {
    const id = Number(query.get("clientId"));
    const player = LEAGUE.players.find((row) => row.clientId === id) ?? LEAGUE.players[0];
    return ok({
      clientId: id,
      level: player.level,
      division: player.division,
      points: player.points,
      badges: player.calibrated ? ["Калибровка пройдена"] : ["Серия побед"],
      history: [
        { at: "2026-10-04", level: Math.max(0, player.level - 0.3) },
        { at: "2026-11-12", level: Math.max(0, player.level - 0.1) },
        { at: "2026-12-18", level: player.level },
      ],
    });
  }
  if (method === "POST") {
    if (body.action === "result") {
      const nameOf = (id: unknown) => LEAGUE.players.find((player) => player.clientId === Number(id))?.name ?? String(id);
      LEAGUE.matches.unshift({ id: `dm-${Date.now()}`, score: String(body.score ?? "6-4 6-3"), status: "pending", a: nameOf(body.playerA), b: nameOf(body.playerB) });
    }
    if (body.action === "confirm" || body.action === "resolve") {
      const match = LEAGUE.matches.find((row) => row.id === body.id);
      if (match) match.status = "confirmed";
    }
    if (body.action === "dispute") {
      const match = LEAGUE.matches.find((row) => row.id === body.id);
      if (match) match.status = "disputed";
    }
    return ok({ ok: true });
  }
  return ok({
    season: seasonFromDate(todayOmsk()),
    bounds: { bronzeMax: 2.4, silverMax: 3.4, goldMax: 4.9 },
    players: LEAGUE.players,
    matches: LEAGUE.matches,
    flags: [{ kind: "pattern", detail: "Счёт 6-0 6-0 повторился 2 раза" }],
    pairs: [{ name: `${shortClient(17).name} / ${shortClient(19).name}`, points: 28 }, { name: `${shortClient(21).name} / ${shortClient(23).name}`, points: 22 }],
  });
}

function recApi(method: string, body: Record<string, unknown>): Result {
  if (method === "PATCH") {
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : body.id ? [String(body.id)] : [];
    for (const row of RECS) if (ids.includes(row.id)) {
      if (body.undo && row.prevStatus) row.status = row.prevStatus;
      else if (body.status) {
        row.prevStatus = row.status;
        row.status = String(body.status);
      }
      if (typeof body.reason === "string" && body.reason.trim()) row.reason = body.reason.trim();
    }
    return ok({ ok: true });
  }
  return ok({ rows: RECS });
}

function recRules(method: string, body: Record<string, unknown>): Result {
  if (method === "PATCH") {
    const rule = RULES.find((row) => row.type === body.type);
    if (rule) {
      rule.autoApprove = Boolean(body.autoApprove);
      rule.weeklyCap = Number(body.weeklyCap ?? rule.weeklyCap);
    }
  }
  return ok({ quiet: "22:00–09:00", rules: RULES });
}

function recMetrics(): Result {
  return ok({
    labelled: true,
    demoData: true,
    conversion: RULES.map((rule, index) => ({ type: rule.type, label: rule.label, sent: 18 + index, booked: 4 + (index % 5) })),
    revenue: 42800,
    utilizationLift: 4,
  });
}

function standingsOf(tournamentId: string) {
  const map = new Map<string, { name: string; played: number; wins: number; points: number }>();
  for (const m of getStore().matches.filter((row) => row.tournament_id === tournamentId && row.status === "done")) {
    for (const name of [m.side_a, m.side_b]) {
      if (!map.has(name)) map.set(name, { name, played: 0, wins: 0, points: 0 });
    }
    const a = map.get(m.side_a)!;
    const b = map.get(m.side_b)!;
    a.played += 1;
    b.played += 1;
    a.points += m.score_a ?? 0;
    b.points += m.score_b ?? 0;
    if ((m.score_a ?? 0) > (m.score_b ?? 0)) a.wins += 1;
    if ((m.score_b ?? 0) > (m.score_a ?? 0)) b.wins += 1;
  }
  return [...map.values()].sort((x, y) => y.wins - x.wins || y.points - x.points);
}

let installed = false;

export function installMockApi() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method || (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET") || "GET").toUpperCase();
    if (url.includes("/api/")) {
      const body = await readBody(init);
      return json(handle(method, url, body));
    }
    return original(input, init);
  };
}

export function mockHandle(method: string, url: string, body: Record<string, unknown> = {}) {
  return handle(method, url, body);
}
