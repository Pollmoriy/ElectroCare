import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { STEPS, type TourStep } from './tourSteps';
import './Tour.css';

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 10; // «воздух» вокруг подсвеченного места
const MARGIN = 16; // отступ подсказки от края окна
const GAP = 20; // расстояние от подсвеченного места до подсказки

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Ждёт, пока функция что-нибудь найдёт (страница могла ещё не прорисоваться). */
async function waitFor<T>(find: () => T | null, timeout = 3000): Promise<T | null> {
  const end = Date.now() + timeout;
  for (;;) {
    const found = find();
    if (found) return found;
    if (Date.now() > end) return null;
    await sleep(50);
  }
}

/** Ищет элемент по списку селекторов. Запись «селектор => родитель» подсвечивает ближайшего родителя найденного элемента. */
function findTarget(step: TourStep): HTMLElement | null {
  for (const entry of step.target ?? []) {
    const [selector, parent] = entry.split(' => ');
    let el: HTMLElement | null = null;
    try {
      el = document.querySelector<HTMLElement>(selector!);
      if (el && parent) el = el.closest<HTMLElement>(parent) ?? el;
    } catch {
      continue; // неверный селектор — пропускаем
    }
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

/** **жирный** текст в подсказках */
function rich(text: string): ReactNode {
  return text.split('**').map((part, i) => (i % 2 === 1 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>));
}

type Side = 'top' | 'bottom' | 'left' | 'right';

/** Где показать подсказку: рядом с подсвеченным местом, а если места нет — внизу окна. */
function layoutCard(rect: Rect | null, card: { w: number; h: number }, preferred: TourStep['placement']) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  if (!rect) return { top: Math.max(MARGIN, (vh - card.h) / 2), left: Math.max(MARGIN, (vw - card.w) / 2), arrow: null };

  const space: Record<Side, number> = {
    bottom: vh - (rect.top + rect.height) - MARGIN,
    top: rect.top - MARGIN,
    right: vw - (rect.left + rect.width) - MARGIN,
    left: rect.left - MARGIN,
  };
  const fits: Record<Side, boolean> = {
    bottom: space.bottom >= card.h + GAP,
    top: space.top >= card.h + GAP,
    right: space.right >= card.w + GAP,
    left: space.left >= card.w + GAP,
  };
  const order: Side[] = ['bottom', 'top', 'right', 'left'];
  const wanted = preferred && preferred !== 'auto' ? [preferred, ...order.filter((s) => s !== preferred)] : order;
  const side = wanted.find((s) => fits[s]);

  if (!side) {
    // подсвеченное место занимает почти весь экран — подсказка внизу окна, поверх него
    return { top: vh - card.h - MARGIN, left: clamp((vw - card.w) / 2, MARGIN, vw - card.w - MARGIN), arrow: null };
  }

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  if (side === 'bottom' || side === 'top') {
    const left = clamp(cx - card.w / 2, MARGIN, vw - card.w - MARGIN);
    return {
      top: side === 'bottom' ? rect.top + rect.height + GAP : rect.top - card.h - GAP,
      left,
      arrow: { side, offset: clamp(cx - left, 28, card.w - 28) },
    };
  }
  const top = clamp(cy - card.h / 2, MARGIN, vh - card.h - MARGIN);
  return {
    top,
    left: side === 'right' ? rect.left + rect.width + GAP : rect.left - card.w - GAP,
    arrow: { side, offset: clamp(cy - top, 28, card.h - 28) },
  };
}

export default function Tour({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;
  const startPath = useRef(location.pathname);

  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState({ w: 480, h: 300 });
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const step = STEPS[index]!;
  const stepRef = useRef(step);
  stepRef.current = step;
  const last = index === STEPS.length - 1;

  const close = () => {
    if (pathRef.current !== startPath.current) navigate(startPath.current); // возвращаем врача туда, где он был
    onClose();
  };
  const next = () => (last ? close() : setIndex((i) => Math.min(STEPS.length - 1, i + 1)));
  const back = () => setIndex((i) => Math.max(0, i - 1));

  // ---- подготовка шага: переходим на нужную страницу, нажимаем нужную вкладку, ищем что подсвечивать ----
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const switching = !!step.route && pathRef.current !== step.route;
  
      if (switching) navigate(step.route!);
  
      if (step.click) {
        const button = await waitFor(
          () => document.querySelector<HTMLElement>(step.click!),
          2000
        );
  
        if (cancelled) return;
  
        button?.click();
        await sleep(100);
      }
  
      let found: HTMLElement | null = null;
  
      if (step.target) {
        found = await waitFor(
          () => findTarget(step),
          switching || step.click ? 2500 : 500
        );
  
        if (cancelled) return;
  
        if (found) {
          const r = found.getBoundingClientRect();
          const visible = r.top >= 0 && r.bottom <= window.innerHeight;
  
          if (!visible) {
            const tall = r.height > window.innerHeight * 0.7;
  
            found.scrollIntoView({
              block: tall ? 'start' : 'center',
              inline: 'nearest',
            });
  
            await sleep(80);
  
            if (cancelled) return;
          }
        }
      }
  
      // Устанавливаем новую область.
      // CSS transition плавно переместит подсветку.
      setTarget(found);
      setLoading(false);
    })();
  
    return () => {
      cancelled = true;
    };
  
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // ---- следим за положением подсвеченного места (страница может прокручиваться и менять размер) ----
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (target && !document.contains(target)) {
        // страница перерисовалась и подменила элемент — ищем его заново
        const again = findTarget(stepRef.current);
        if (again) setTarget(again);
      }
      if (target && document.contains(target)) {
        const r = target.getBoundingClientRect();
        const next: Rect = { top: r.top, left: r.left, width: r.width, height: r.height };
        setRect((prev) =>
          prev && Math.abs(prev.top - next.top) < 0.5 && Math.abs(prev.left - next.left) < 0.5 && Math.abs(prev.width - next.width) < 0.5 && Math.abs(prev.height - next.height) < 0.5
            ? prev
            : next,
        );
      } else if (!loading) {
        setRect((prev) => (prev === null ? prev : null));
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [target, loading]);

  // размер подсказки нужен, чтобы поставить её на правильное место
  useLayoutEffect(() => {
    const r = cardRef.current?.getBoundingClientRect();
    if (r && (Math.abs(r.width - card.w) > 0.5 || Math.abs(r.height - card.h) > 0.5)) setCard({ w: r.width, h: r.height });
  });

  // клавиши: Esc — закрыть, стрелки — вперёд/назад
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!loading) nextRef.current?.focus();
  }, [index, loading]);

  // ---- геометрия ----
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const hole = rect
    ? (() => {
        const top = Math.max(6, rect.top - PAD);
        const left = Math.max(6, rect.left - PAD);
        const bottom = Math.min(vh - 6, rect.top + rect.height + PAD);
        const right = Math.min(vw - 6, rect.left + rect.width + PAD);
        return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
      })()
    : null;
  const pos = layoutCard(hole, card, step.placement);
  const percent = ((index + 1) / STEPS.length) * 100;

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-label="Обучение работе с программой">
      <div className="tour-shield" />
      {hole ? (
        <div className="tour-hole" style={hole}>
          <span className="tour-hole-pulse" />
        </div>
      ) : (
        <div className="tour-dim" />
      )}

      {loading && <div className="tour-loading">Открываем раздел…</div>}

      <div
        ref={cardRef}
        className={`tour-card${loading ? ' is-loading' : ''}`}
        style={{ top: pos.top, left: pos.left }}
        aria-live="polite"
      >
        {pos.arrow && <i className={`tour-arrow tour-arrow-${pos.arrow.side}`} style={pos.arrow.side === 'top' || pos.arrow.side === 'bottom' ? { left: pos.arrow.offset } : { top: pos.arrow.offset }} />}

        <div className="tour-card-head">
          <span className="tour-chapter">{step.chapter}</span>
          <span className="tour-count">
            Шаг {index + 1} из {STEPS.length}
          </span>
          <button className="tour-close" onClick={close} aria-label="Закрыть обучение" title="Закрыть обучение (Esc)">
            <X size={22} />
          </button>
        </div>
        <div className="tour-progress" aria-hidden="true">
          <div style={{ width: `${percent}%` }} />
        </div>

        <h3 className="tour-title">{step.title}</h3>
        {step.text.map((p, i) => (
          <p key={i} className="tour-text">
            {rich(p)}
          </p>
        ))}
        {step.tip && <p className="tour-tip">💡 {rich(step.tip)}</p>}

        <div className="tour-actions">
          {index === 0 ? (
            <button className="tour-btn-secondary" onClick={close}>
              Не сейчас
            </button>
          ) : (
            <button className="tour-btn-secondary" onClick={back}>
              <ArrowLeft size={20} /> Назад
            </button>
          )}
          <button ref={nextRef} className="tour-btn-primary" onClick={next}>
            {last ? (
              <>
                <Check size={20} /> Завершить
              </>
            ) : index === 0 ? (
              <>
                Начать обучение <ArrowRight size={20} />
              </>
            ) : (
              <>
                Далее <ArrowRight size={20} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
