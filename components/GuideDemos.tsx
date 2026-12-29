"use client";

export const GUIDE_LESSONS = [
  {
    id: "book",
    title: "Бронь за 5 секунд",
    text: "Клик по пустому слоту сразу считает 2 000 ₽ и ставит жёлтую карточку аренды.",
  },
  {
    id: "drag",
    title: "Перенос и продление мышкой",
    text: "Перетащите бронь с Корта 1 на Корт 2. Свободный слот подсветится зелёным.",
  },
  {
    id: "call",
    title: "Умный обзвон на турнир",
    text: "Выберите кандидата 94%, нажмите «Записать» — счётчик сменится с 16/20 на 17/20.",
  },
  {
    id: "menu",
    title: "Меню ПКМ",
    text: "Правый клик по карточке открывает стеклянное меню действий.",
  },
] as const;

export function GuideDemo({ id, compact = false }: { id: (typeof GUIDE_LESSONS)[number]["id"]; compact?: boolean }) {
  return (
    <div className={`guide-demo ${compact ? "guide-demo-compact" : ""}`} data-demo={id}>
      {id === "book" ? <BookDemo /> : null}
      {id === "drag" ? <DragDemo /> : null}
      {id === "call" ? <CallDemo /> : null}
      {id === "menu" ? <MenuDemo /> : null}
    </div>
  );
}

function Cursor() {
  return (
    <svg className="guide-cursor" viewBox="0 0 24 24" aria-hidden>
      <path d="M4 3.5 19 12.2l-6.2 1.5 3.4 6.6-2.5 1.3-3.4-6.6L4 18.8V3.5Z" fill="#f4f7f8" stroke="#111619" strokeWidth="1.2" />
    </svg>
  );
}

function BookDemo() {
  return (
    <div className="guide-stage">
      <div className="guide-mini-grid">
        <div className="guide-time">08:00</div>
        <div className="guide-slot guide-slot-empty">
          <span className="guide-price">2 000 ₽</span>
        </div>
        <div className="guide-slot" />
        <div className="guide-time">09:00</div>
        <div className="guide-slot" />
        <div className="guide-slot" />
      </div>
      <div className="guide-card guide-card-book">08:00–09:00 · 2 000 ₽</div>
      <Cursor />
    </div>
  );
}

function DragDemo() {
  return (
    <div className="guide-stage">
      <div className="guide-courts">
        <span>Корт 1</span>
        <span>Корт 2</span>
      </div>
      <div className="guide-mini-grid guide-mini-2">
        <div className="guide-slot" />
        <div className="guide-slot guide-slot-free" />
        <div className="guide-slot" />
        <div className="guide-slot" />
      </div>
      <div className="guide-card guide-card-drag">10:00 · Иванов</div>
      <Cursor />
    </div>
  );
}

function CallDemo() {
  return (
    <div className="guide-stage guide-stage-call">
      <div className="guide-counter">
        <span className="guide-count-a">16/20</span>
        <span className="guide-count-b">17/20</span>
      </div>
      <div className="guide-candidate">
        <span>Соколова · 94%</span>
        <span className="guide-book-btn">Записать</span>
      </div>
      <Cursor />
    </div>
  );
}

function MenuDemo() {
  return (
    <div className="guide-stage">
      <div className="guide-card guide-card-static">12:00–13:00 · аренда</div>
      <div className="guide-menu">
        <span>Открыть</span>
        <span>Оплата</span>
        <span>+1 час</span>
        <span className="guide-menu-danger">Отменить</span>
      </div>
      <Cursor />
    </div>
  );
}
