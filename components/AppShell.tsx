"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Banknote,
  CalendarDays,
  CalendarPlus,
  ChartColumn,
  CircleHelp,
  Clock,
  Contact,
  Copy,
  Dumbbell,
  GraduationCap,
  Hourglass,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Move,
  Package,
  PanelRight,
  Phone,
  Plug,
  ScrollText,
  Search,
  Sun,
  Trash2,
  Trophy,
  Medal,
  Sparkles,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { GUIDE_LESSONS, GuideDemo } from "@/components/GuideDemos";

type NavItem = { href: string; label: string; icon: LucideIcon };
type NavSection = { title: string; items: NavItem[] };

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Работа",
    items: [
      { href: "/", label: "Расписание", icon: CalendarDays },
      { href: "/clients", label: "Клиенты", icon: Users },
      { href: "/tournaments", label: "Турниры", icon: Trophy },
      { href: "/league", label: "Лига", icon: Medal },
      { href: "/recommendations", label: "Рекомендации", icon: Sparkles },
      { href: "/cash", label: "Касса", icon: Banknote },
      { href: "/pbx", label: "Звонки", icon: Phone },
      { href: "/waitlist", label: "Ожидание", icon: Hourglass },
    ],
  },
  {
    title: "Управление",
    items: [
      { href: "/dashboard", label: "Сводка", icon: LayoutDashboard },
      { href: "/finance", label: "Финансы", icon: Landmark },
      { href: "/reports", label: "Отчёты", icon: ChartColumn },
      { href: "/staff", label: "Сотрудники", icon: Contact },
    ],
  },
  {
    title: "Настройки",
    items: [
      { href: "/staff/access", label: "Доступ", icon: KeyRound },
      { href: "/audit", label: "Журнал", icon: ScrollText },
      { href: "/notify", label: "Сообщения", icon: MessageSquare },
      { href: "/integrations", label: "Интеграции", icon: Plug },
      { href: "/learn", label: "Обучение", icon: GraduationCap },
    ],
  },
];

const MOBILE_NAV = [
  { href: "/", label: "Корты", icon: CalendarDays },
  { href: "/tournaments", label: "Турниры", icon: Trophy },
  { href: "/clients", label: "Клиенты", icon: Users },
  { href: "/cash", label: "Касса", icon: Banknote },
];

function navAllowed(href: string, me: { role?: string; canSeeFinance: boolean; canSeeAudit: boolean; canManageAccess: boolean } | null) {
  if (!me) return true;
  const desk = me.role === "admin" || me.role === "trainer";
  if (desk && ["/dashboard", "/finance", "/reports", "/staff", "/staff/access", "/audit", "/notify", "/integrations"].includes(href)) return false;
  if (href === "/cash" && me.role === "trainer") return false;
  if ((href === "/finance" || href === "/reports" || href === "/dashboard") && !me.canSeeFinance) return false;
  if (href === "/audit" && !me.canSeeAudit) return false;
  if (href === "/staff/access" && !me.canManageAccess) return false;
  return true;
}

type MenuItem = {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  danger?: boolean;
  sepBefore?: boolean;
  run: () => void;
};

type CtxDetail = {
  kind: "slot" | "booking" | "tournament" | "client" | "page";
  courtId?: string;
  branchId?: string;
  startMin?: number;
  bookingId?: string;
  tournamentId?: string;
  clientId?: number;
  phone?: string;
};

const PALETTE_ACTIONS: { id: string; label: string; hint: string; run: (router: { push: (href: string) => void }) => void }[] = [
  { id: "book", label: "Новая бронь", hint: "N", run: () => window.dispatchEvent(new Event("fp-quick")) },
  { id: "schedule", label: "Расписание", hint: "сетка", run: (router) => router.push("/") },
  { id: "clients", label: "Клиенты", hint: "база", run: (router) => router.push("/clients") },
  { id: "tournaments", label: "Турниры", hint: "T", run: (router) => router.push("/tournaments") },
  { id: "suggest", label: "Подобрать дату турнира", hint: "турниры", run: (router) => router.push("/tournaments") },
  { id: "cash", label: "Касса", hint: "C", run: (router) => router.push("/cash") },
  { id: "import", label: "Импорт клиентов", hint: "файл", run: (router) => router.push("/clients/import") },
  { id: "learn", label: "Обучение и горячие клавиши", hint: "справка", run: (router) => router.push("/learn") },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [themeReady, setThemeReady] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[]; active: number } | null>(null);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{
    clients: { id: number; last_name: string; first_name: string; phone: string }[];
    bookings: { id: string; title: string; start_at: string; client_name: string | null }[];
    tournaments: { id: string; name: string }[];
  }>({
    clients: [],
    bookings: [],
    tournaments: [],
  });
  const [tour, setTour] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [toastUndo, setToastUndo] = useState(true);
  const [toastRetry, setToastRetry] = useState(false);
  const [confirmText, setConfirmText] = useState<string | null>(null);
  const confirmResolve = useRef<((ok: boolean) => void) | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [me, setMe] = useState<{ role: string; roleLabel: string; canSeeFinance: boolean; canSeeAudit: boolean; canManageAccess: boolean; demo?: boolean } | null>(null);
  const [demoClosed, setDemoClosed] = useState("");
  const [leadCount, setLeadCount] = useState(0);
  const searchTimer = useRef<number | null>(null);

  useEffect(() => {
    api<{ role: string; roleLabel: string; canSeeFinance: boolean; canSeeAudit: boolean; canManageAccess: boolean; demo?: boolean }>("/api/me")
      .then(setMe)
      .catch((error: Error) => setDemoClosed(error.message || "Демо-просмотр закрыт"));
    const loadLeads = () => {
      api<{ rows: { status: string }[] }>("/api/leads")
        .then((data) => setLeadCount(data.rows.filter((row) => row.status === "new").length))
        .catch(() => undefined);
    };
    loadLeads();
    window.addEventListener("fp-refresh", loadLeads);
    return () => window.removeEventListener("fp-refresh", loadLeads);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("fp-theme");
    const fromDom = document.documentElement.dataset.theme;
    const next = saved === "light" || saved === "dark" ? saved : fromDom === "light" ? "light" : "dark";
    setTheme(next);
    setThemeReady(true);
    document.documentElement.dataset.theme = next;
  }, []);

  useEffect(() => {
    const onNav = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as HTMLElement).closest("a");
      const href = link?.getAttribute("href");
      if (!link || !href || !href.startsWith("/") || link.target) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const start = document.startViewTransition?.bind(document);
      if (!start) return;
      event.preventDefault();
      start(() => new Promise<void>((resolve) => {
        router.push(href);
        const started = Date.now();
        const tick = () => {
          const here = window.location.pathname + window.location.search;
          if (here === href || Date.now() - started > 400) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }));
    };
    document.addEventListener("click", onNav);
    return () => document.removeEventListener("click", onNav);
  }, [router]);

  useEffect(() => {
    if (!themeReady) return;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("fp-theme", theme);
    document.cookie = `fp-theme=${theme};path=/;max-age=31536000;samesite=lax`;
  }, [theme, themeReady]);

  useEffect(() => {
    if (me?.role !== "observer") {
      delete document.body.dataset.readonly;
      return;
    }
    document.body.dataset.readonly = "1";
    const lock = () => {
      document.querySelectorAll("button, input, select, textarea").forEach((node) => {
        const el = node as HTMLButtonElement;
        if (el.closest("nav, .palette, [data-view], .hint-ok")) return;
        if (el.dataset.view === "1") return;
        el.disabled = true;
        el.title = me.demo ? "Демо-режим: только просмотр" : "Наблюдатель только смотрит";
      });
    };
    lock();
    const observer = new MutationObserver(lock);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [me, path]);

  const showToast = useCallback((text: string, undo = true) => {
    setToast(text);
    setToastUndo(undo);
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const undo = useCallback(async () => {
    try {
      await api("/api/undo", { method: "POST" });
      window.dispatchEvent(new Event("fp-refresh"));
      showToast("Действие отменено");
    } catch {
      showToast("Нечего отменять");
    }
  }, [showToast]);

  const openMenu = useCallback(
    (x: number, y: number, detail: CtxDetail) => {
      const items: MenuItem[] = [];
      if (detail.kind === "slot") {
        items.push(
          { id: "book", label: "Забронировать корт", hint: "N", icon: CalendarPlus, run: () => window.dispatchEvent(new CustomEvent("fp-book", { detail })) },
          { id: "train", label: "Поставить тренировку", icon: Dumbbell, run: () => window.dispatchEvent(new CustomEvent("fp-book", { detail: { ...detail, type: "training" } })) },
          { id: "tour", label: "Создать турнир", hint: "T", icon: Trophy, sepBefore: true, run: () => router.push("/tournaments") },
          { id: "find", label: "Найти клиента на этот слот", hint: "Ctrl+K", icon: Search, run: () => setPalette(true) },
        );
      } else if (detail.kind === "tournament") {
        items.push(
          { id: "open-tn", label: "Открыть турнир", icon: Trophy, run: () => router.push(`/tournaments/${detail.tournamentId}`) },
          { id: "edit-tn", label: "Изменить корты/время", icon: Move, run: () => window.dispatchEvent(new CustomEvent("fp-edit-tournament", { detail })) },
          { id: "cancel-tn", label: "Отменить", icon: Trash2, danger: true, sepBefore: true, run: () => window.dispatchEvent(new CustomEvent("fp-cancel", { detail })) },
        );
      } else if (detail.kind === "booking") {
        items.push(
          { id: "open", label: "Открыть карточку", icon: PanelRight, run: () => window.dispatchEvent(new CustomEvent("fp-open-booking", { detail })) },
          { id: "pay", label: "Отметить оплату", icon: Banknote, run: () => window.dispatchEvent(new CustomEvent("fp-pay", { detail })) },
          { id: "ext", label: "Продлить на +1 час", icon: Clock, sepBefore: true, run: () => window.dispatchEvent(new CustomEvent("fp-extend", { detail })) },
          { id: "inv", label: "Добавить инвентарь", icon: Package, run: () => window.dispatchEvent(new CustomEvent("fp-inventory", { detail })) },
          { id: "move", label: "Перенести", icon: Move, run: () => showToast("Перетащите бронь на свободный слот") },
          { id: "cancel", label: "Отменить бронь", hint: "Del", icon: Trash2, danger: true, sepBefore: true, run: () => window.dispatchEvent(new CustomEvent("fp-cancel", { detail })) },
        );
      } else if (detail.kind === "client") {
        items.push(
          { id: "bookc", label: "Записать на корт", icon: CalendarPlus, run: () => router.push("/") },
          { id: "invite", label: "Пригласить на турнир", icon: Trophy, run: () => router.push("/tournaments") },
          {
            id: "copy",
            label: "Скопировать телефон",
            icon: Copy,
            sepBefore: true,
            run: () => {
              if (detail.phone) navigator.clipboard.writeText(detail.phone);
              showToast("Телефон скопирован");
            },
          },
          { id: "profile", label: "Открыть профиль", icon: UserRound, run: () => router.push(`/clients/${detail.clientId}`) },
        );
      } else {
        items.push(
          { id: "n", label: "Быстрая бронь", hint: "N", icon: CalendarPlus, run: () => window.dispatchEvent(new Event("fp-quick")) },
          { id: "t", label: "Новый турнир", hint: "T", icon: Trophy, run: () => router.push("/tournaments") },
          { id: "k", label: "Поиск", hint: "Ctrl+K", icon: Search, sepBefore: true, run: () => setPalette(true) },
          { id: "l", label: "Обучение", icon: GraduationCap, run: () => setHelpOpen(true) },
          { id: "b", label: "Переключить филиал", icon: Menu, sepBefore: true, run: () => window.dispatchEvent(new Event("fp-branch")) },
          { id: "th", label: "Сменить тему", icon: theme === "dark" ? Sun : Moon, run: () => setTheme((v) => (v === "dark" ? "light" : "dark")) },
        );
      }
      setMenu({ x, y, items, active: 0 });
    },
    [router, showToast, theme],
  );

  useEffect(() => {
    const onCtx = (e: MouseEvent) => {
      if (e.shiftKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable='true']")) return;
      e.preventDefault();
      const slot = t.closest("[data-slot]") as HTMLElement | null;
      const booking = t.closest("[data-booking]") as HTMLElement | null;
      const client = t.closest("[data-client]") as HTMLElement | null;
      if (booking?.dataset.tournament) {
        openMenu(e.clientX, e.clientY, { kind: "tournament", bookingId: booking.dataset.booking, tournamentId: booking.dataset.tournament });
      } else if (booking) {
        openMenu(e.clientX, e.clientY, { kind: "booking", bookingId: booking.dataset.booking });
      } else if (slot) {
        openMenu(e.clientX, e.clientY, {
          kind: "slot",
          courtId: slot.dataset.court,
          branchId: slot.dataset.branch,
          startMin: Number(slot.dataset.start),
        });
      } else if (client) {
        openMenu(e.clientX, e.clientY, { kind: "client", clientId: Number(client.dataset.client), phone: client.dataset.phone });
      } else {
        openMenu(e.clientX, e.clientY, { kind: "page" });
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      }
      if (e.key === "Escape") {
        setMenu(null);
        setPalette(false);
        setHelpOpen(false);
        setMoreOpen(false);
      }
      if (menu) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setMenu((m) => (m ? { ...m, active: (m.active + 1) % m.items.length } : m));
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setMenu((m) => (m ? { ...m, active: (m.active - 1 + m.items.length) % m.items.length } : m));
        }
        if (e.key === "Enter" && menu.items[menu.active]) {
          menu.items[menu.active].run();
          setMenu(null);
        }
      }
      if (!palette && !menu && !(e.target as HTMLElement).closest("input, textarea")) {
        if (e.key.toLowerCase() === "n") window.dispatchEvent(new Event("fp-quick"));
        if (e.key.toLowerCase() === "t") router.push("/tournaments");
        if (e.key.toLowerCase() === "c") router.push("/cash");
      }
    };
    const onClick = () => setMenu(null);
    const onUndo = () => undo();
    window.addEventListener("contextmenu", onCtx);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    window.addEventListener("fp-undo", onUndo);
    const onConfirm = (e: Event) => {
      const detail = (e as CustomEvent<{ text: string; resolve: (ok: boolean) => void }>).detail;
      confirmResolve.current?.(false);
      confirmResolve.current = detail.resolve;
      setConfirmText(detail.text);
    };
    window.addEventListener("fp-confirm", onConfirm);
    window.addEventListener("fp-toast", ((e: CustomEvent<string | { text: string; undo?: boolean; retry?: boolean }>) => {
      if (typeof e.detail === "string") {
        const retry = /Нет сети|Failed to fetch|Ошибка запроса/i.test(e.detail);
        setToastRetry(retry);
        showToast(retry ? "Нет сети. Можно повторить." : e.detail, !retry && !/занят|Ошибка|Конфликт|Нельзя/i.test(e.detail));
      } else {
        setToastRetry(Boolean(e.detail.retry));
        showToast(e.detail.text, e.detail.undo !== false);
      }
    }) as EventListener);
    return () => {
      window.removeEventListener("contextmenu", onCtx);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
      window.removeEventListener("fp-undo", onUndo);
      window.removeEventListener("fp-confirm", onConfirm);
    };
  }, [menu, openMenu, palette, router, showToast, undo]);

  useEffect(() => {
    if (!palette) return;
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      api<typeof hits>(`/api/search?q=${encodeURIComponent(query)}`).then(setHits).catch(() => undefined);
    }, 120);
  }, [palette, query]);

  const tourCopy = useMemo(
    () => [
      "Это сетка кортов. Кликните пустой слот — запись за два шага.",
      "Жёлтая карточка — аренда, синяя — турнир, зелёная — тренировка.",
      "Ctrl+K ищет клиента среди 3 000 записей. Правая кнопка открывает действия.",
      "В турнире откройте умный обзвон: система сама предложит людей с высокой явкой.",
    ],
    [],
  );

  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => navAllowed(item.href, me)),
  })).filter((section) => section.items.length > 0);
  const moreActive = sections.some((section) => section.items.some((item) => item.href !== "/" && path.startsWith(item.href) && !MOBILE_NAV.some((m) => m.href === item.href)));

  if (path === "/book" || path.startsWith("/book/")) {
    if (demoClosed && !me) {
      return (
        <main className="min-h-screen grid place-items-center p-6">
          <div className="card p-6 max-w-lg">
            <div className="display text-2xl mb-2">Демо-просмотр закрыт</div>
            <p>{demoClosed}</p>
          </div>
        </main>
      );
    }
    return (
      <>
        <div className="demo-banner">Демо-версия · данные выдуманы</div>
        {children}
      </>
    );
  }

  if (demoClosed && !me) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 max-w-lg">
          <div className="display text-2xl mb-2">Демо-просмотр закрыт</div>
          <p>{demoClosed}</p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <div className="demo-banner">Демо-версия · данные выдуманы</div>
      <div className="flex flex-1 min-h-0">
      <aside className="desktop-only w-[232px] shrink-0 border-r border-[var(--line)] bg-[var(--bg-2)] p-4 flex flex-col gap-4">
        <div>
          <div className="display text-2xl text-[var(--accent)]">FLEX PADEL</div>
          <div className="muted text-sm">CRM · Омск{me ? ` · ${me.roleLabel}` : ""}</div>
        </div>
        <nav className="flex flex-col gap-3 overflow-auto">
          {sections.map((section) => (
            <div key={section.title} className="flex flex-col gap-1">
              <div className="muted text-[11px] uppercase tracking-wide px-3">{section.title}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const on = path === item.href || (item.href !== "/" && path.startsWith(item.href) && !(item.href === "/staff" && path.startsWith("/staff/")));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    className="flex items-center gap-2 rounded-xl px-3 py-2"
                    style={{ background: on ? "color-mix(in srgb, var(--accent) 18%, transparent)" : "transparent" }}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <button className="btn btn-ghost mt-auto" data-view="1" onClick={() => setTour(true)}>
          <CircleHelp size={16} /> Показать тур
        </button>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="app-header h-14 border-b border-[var(--line)] bg-[var(--bg-2)] px-4 flex items-center gap-3">
          <div className="display text-lg mobile-only text-[var(--accent)]">FLEX</div>
          <button className="btn btn-ghost" data-view="1" onClick={() => setPalette(true)}>
            <Search size={16} /> Поиск
            <span className="muted desktop-only">Ctrl+K</span>
          </button>
          {leadCount ? (
            <button className="btn btn-ghost header-leads" data-view="1" onClick={() => window.dispatchEvent(new Event("fp-open-day-plan"))}>
              Заявки · {leadCount}
            </button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            <button className="btn btn-ghost" data-view="1" onClick={() => setHelpOpen(true)} aria-label="Обучение">
              <CircleHelp size={16} />
            </button>
            <button className="btn btn-ghost" data-view="1" onClick={() => setTheme((v) => (v === "dark" ? "light" : "dark"))}>
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <main key={path} className="app-main page-in flex-1 min-h-0 p-3 md:p-5">{children}</main>
      </div>

      <nav className="mobile-only mobile-nav fixed bottom-0 inset-x-0 border-t border-[var(--line)] bg-[var(--bg-2)] grid grid-cols-5">
        {MOBILE_NAV.filter((item) => navAllowed(item.href, me)).map((item) => {
          const Icon = item.icon;
          const on = path === item.href || (item.href !== "/" && path.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              className="flex flex-col items-center justify-center text-[11px] gap-1 px-1"
              style={{ color: on ? "var(--accent)" : "var(--text)" }}
            >
              <Icon size={18} />
              {item.label}
            </Link>
          );
        })}
        <button
          className="flex flex-col items-center justify-center text-[11px] leading-none gap-1 px-1"
          style={{ color: moreActive || moreOpen ? "var(--accent)" : "var(--text)", fontSize: 11 }}
          onClick={() => setMoreOpen((v) => !v)}
        >
          <MoreHorizontal size={18} />
          Ещё
        </button>
      </nav>

      {moreOpen ? (
        <div className="mobile-only fixed inset-0 z-[72] bg-black/40" onClick={() => setMoreOpen(false)}>
          <div className="absolute bottom-[calc(5.5rem+env(safe-area-inset-bottom))] inset-x-3 card p-2 max-h-[calc(100dvh-8.5rem)] overflow-auto" onClick={(e) => e.stopPropagation()}>
            {sections.map((section) => (
              <div key={section.title} className="mb-2">
                <div className="muted text-[11px] uppercase tracking-wide px-3 py-1">{section.title}</div>
                {section.items
                  .filter((item) => !MOBILE_NAV.some((m) => m.href === item.href))
                  .map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch
                        className="flex items-center gap-2 rounded-xl px-3 py-3"
                        onClick={() => setMoreOpen(false)}
                      >
                        <Icon size={18} />
                        {item.label}
                      </Link>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {menu ? (
        <div
          className="ctx backdrop-blur-md"
          style={{ left: Math.min(menu.x, window.innerWidth - 280), top: Math.min(menu.y, window.innerHeight - 320) }}
        >
          {menu.items.map((item, i) => {
            const Icon = item.icon;
            return (
              <div key={item.id}>
                {item.sepBefore ? <div className="ctx-sep" /> : null}
                <button
                  data-active={i === menu.active}
                  data-danger={item.danger ? "true" : "false"}
                  onClick={() => {
                    item.run();
                    setMenu(null);
                  }}
                >
                  <span className="ctx-label">
                    <Icon size={15} strokeWidth={1.8} />
                    {item.label}
                  </span>
                  {item.hint ? <span className="muted">{item.hint}</span> : null}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {helpOpen ? (
        <div className="fixed inset-0 z-[74] bg-black/35" onClick={() => setHelpOpen(false)}>
          <aside className="help-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="display text-2xl">Подсказки</div>
              <button className="btn btn-ghost" data-view="1" onClick={() => setHelpOpen(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <p className="muted text-sm mb-3">Можно подсмотреть действие, не уходя из текущего экрана.</p>
            <div className="flex flex-col gap-3 overflow-auto">
              {GUIDE_LESSONS.map((lesson) => (
                <div key={lesson.id} className="card p-3">
                  <GuideDemo id={lesson.id} compact />
                  <div className="font-semibold mt-2">{lesson.title}</div>
                  <div className="muted text-sm mt-1">{lesson.text}</div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : null}

      {palette ? (
        <div className="fixed inset-0 z-[75] bg-black/45 flex items-start justify-center pt-[12vh]" onClick={() => setPalette(false)}>
          <div className="card modal-pop palette w-[min(640px,92vw)] p-3" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              className="field"
              placeholder="Клиент, бронь, турнир или действие"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="mt-2 max-h-[50vh] overflow-auto">
              {PALETTE_ACTIONS.filter((action) => !query || action.label.toLowerCase().includes(query.toLowerCase())).map((action) => (
                <button
                  key={action.id}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--surface-2)]"
                  onClick={() => {
                    action.run(router);
                    setPalette(false);
                  }}
                >
                  {action.label}
                  <span className="muted text-sm"> · {action.hint}</span>
                </button>
              ))}
              {hits.clients.map((c) => (
                <button
                  key={c.id}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--surface-2)]"
                  onClick={() => {
                    router.push(`/clients/${c.id}`);
                    setPalette(false);
                  }}
                >
                  {c.last_name} {c.first_name} · {c.phone}
                </button>
              ))}
              {(hits.bookings ?? []).map((b) => (
                <button
                  key={b.id}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--surface-2)]"
                  onClick={() => {
                    const day = new Date(b.start_at).toLocaleDateString("en-CA", { timeZone: "Asia/Omsk" });
                    router.push(`/?date=${day}`);
                    setPalette(false);
                  }}
                >
                  {b.client_name || b.title} · бронь
                </button>
              ))}
              {hits.tournaments.map((t) => (
                <button
                  key={t.id}
                  className="w-full text-left px-3 py-2 rounded-xl"
                  onClick={() => {
                    router.push(`/tournaments/${t.id}`);
                    setPalette(false);
                  }}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {tour ? (
        <div className="fixed inset-0 z-[76] bg-black/50 flex items-end md:items-center justify-center p-4">
          <div className="card modal-pop p-5 w-[min(460px,100%)]">
            <div className="display text-2xl mb-2">Быстрый старт · {tourStep + 1}/4</div>
            <p className="mb-4">{tourCopy[tourStep]}</p>
            <div className="flex gap-2 justify-end">
              <button
                className="btn btn-ghost"
                onClick={() => {
                  localStorage.setItem("fp-tour-done", "1");
                  setTour(false);
                }}
              >
                Пропустить
              </button>
              <button
                className="btn btn-accent"
                onClick={() => {
                  if (tourStep >= 3) {
                    localStorage.setItem("fp-tour-done", "1");
                    setTour(false);
                  } else setTourStep((s) => s + 1);
                }}
              >
                {tourStep >= 3 ? "Начать работу" : "Дальше"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmText ? (
        <div className="fixed inset-0 z-[80] bg-black/45 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Подтверждение">
          <div className="card modal-pop p-5 w-[min(420px,100%)] flex flex-col gap-3">
            <div className="display text-2xl">Подтвердите действие</div>
            <p>{confirmText}</p>
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" type="button" onClick={() => { confirmResolve.current?.(false); confirmResolve.current = null; setConfirmText(null); }}>
                Назад
              </button>
              <button className="btn btn-danger" type="button" onClick={() => { confirmResolve.current?.(true); confirmResolve.current = null; setConfirmText(null); }}>
                Да, продолжить
              </button>
            </div>
          </div>
        </div>
      ) : null}

      </div>

      {toast ? (
        <div className="toast" role="status">
          <span>{toast}</span>
          {toastRetry ? (
            <button className="btn btn-accent" type="button" onClick={() => { setToast(null); window.dispatchEvent(new Event("fp-retry")); }}>
              Повторить
            </button>
          ) : null}
          {toastUndo ? (
            <button className="btn btn-accent" onClick={undo}>
              Отменить
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
