import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

const FAST_AFTER_MS = 2000; // как на приборе: удержание дольше 2 секунд — быстрое изменение
const FAST_EVERY_MS = 150;

/**
 * Кнопка «+» / «−»: нажатие = один шаг; если удерживать дольше 2 секунд — шаги идут часто, пока кнопку не отпустят.
 */
export function useHold(send: (fast: boolean) => void, enabled: boolean) {
  const sendRef = useRef(send);
  sendRef.current = send;
  const delay = useRef<number | undefined>(undefined);
  const repeat = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    window.clearTimeout(delay.current);
    window.clearInterval(repeat.current);
    delay.current = undefined;
    repeat.current = undefined;
  }, []);

  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (!enabled) stop(); // кнопка стала недоступна (например, ток дошёл до предела или процедура закончилась)
  }, [enabled, stop]);

  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (!enabled || e.button !== 0) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      sendRef.current(false);
      stop();
      delay.current = window.setTimeout(() => {
        repeat.current = window.setInterval(() => sendRef.current(true), FAST_EVERY_MS);
      }, FAST_AFTER_MS);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    // с клавиатуры (Enter / пробел) — по одному шагу
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
      if (!enabled || (e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
      e.preventDefault();
      sendRef.current(false);
    },
  };
}
