// Правила индикации прибора (копия device-firmware.ts из backend — только то, что нужно для рисования).

export const INTERVALS = [10, 15, 20, 25, 30] as const;
export const INFINITE = 0; // «по часам врача»

export type LedState = 'off' | 'on' | 'blink';

/**
 * Индикаторы времени (10, 15, 20, 25, 30 мин):
 * «Старт» не нажимали — все погашены; «по часам врача» — все мигают;
 * выбрано время — мигает выбранное, ниже горят; идёт процедура — мигает индикатор, соответствующий остатку (шаг 5 минут).
 */
export function timeLeds(started: boolean, interval: number | null, remainingSec: number | null): { min: number; state: LedState }[] {
  if (!started) return INTERVALS.map((min) => ({ min, state: 'off' as LedState }));
  if (interval === null || interval === INFINITE) return INTERVALS.map((min) => ({ min, state: 'blink' as LedState }));
  const blinkAt = remainingSec === null ? interval : Math.ceil(remainingSec / 60 / 5) * 5;
  return INTERVALS.map((min) => ({ min, state: min === blinkAt ? 'blink' : min < blinkAt ? 'on' : 'off' }));
}

/** Ток для табло: 2,48 на диапазоне 5 мА и 24,8 на диапазоне 50 мА (как на приборе: десятичная точка «переезжает»). */
export const showCurrent = (ma: number, range: 5 | 50 = 5) => (range === 50 ? ma.toFixed(1) : ma.toFixed(2)).replace('.', ',');
