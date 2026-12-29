"use client";

import { GUIDE_LESSONS, GuideDemo } from "@/components/GuideDemos";

export default function LearnPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="display text-3xl">Обучение</div>
      <p className="muted">Короткие живые схемы вместо длинных инструкций. Их можно открыть в любой момент.</p>
      <div className="card p-4">
        <div className="font-semibold mb-2">Горячие клавиши</div>
        <div className="grid md:grid-cols-2 gap-2 text-sm">
          <div><b>Ctrl+K</b> — клиенты, брони, турниры и действия</div>
          <div><b>N</b> — новая бронь</div>
          <div><b>T</b> — турниры</div>
          <div><b>C</b> — касса</div>
          <div><b>Esc</b> — закрыть окно или поиск</div>
          <div><b>Правая кнопка</b> — действия на карточке</div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {GUIDE_LESSONS.map((lesson) => (
          <div key={lesson.id} className="card p-4">
            <GuideDemo id={lesson.id} />
            <div className="font-semibold mt-3">{lesson.title}</div>
            <div className="muted text-sm mt-1">{lesson.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
