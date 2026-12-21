// «Прошивка» аппарата электрофореза — правила, по которым прибор реагирует на кнопки.
// Источник: ТЗ на микроконтроллер прибора (по аналогии с разделами 5 и 6 руководства «Элфор-Проф»).
// Это чистые функции без базы данных и сети: когда появится настоящее подключение (Bluetooth / Wi-Fi),
// эту логику будет выполнять сам прибор, а приложение будет только отправлять ему нажатия кнопок.

/** Время процедуры (минуты). Кнопка «Время» перебирает: «по часам врача» → 10 → 15 → 20 → 25 → 30 → «по часам врача» … */
export const INTERVALS = [10, 15, 20, 25, 30] as const;

/** Режим «по часам врача» — без таймера, ток формируется, пока врач не нажмёт «Стоп». В записи хранится как очень длинная процедура (страховка). */
export const INFINITE = 0;
export const INFINITE_SEC = 4 * 3600;

/** Диапазон тока: 5 мА или 50 мА. */
export type RangeMa = 5 | 50;

/** Шаг одного нажатия «+» / «−»: 0,02 мА на диапазоне 5 мА и 0,2 мА на диапазоне 50 мА. */
export const STEP_MA: Record<RangeMa, number> = { 5: 0.02, 50: 0.2 };

/** Удержание кнопки дольше 2 секунд — ток растёт быстро и непрерывно. Одна «быстрая» команда = столько обычных шагов. */
export const FAST_STEPS = 5;

/** Сколько раз подряд нажимали «+», пока пациент не подключён: 0,02 → 0,04 → 0,06 → 0,08 — на 4-м нажатии прибор подаёт длинный сигнал «пациент не подключён». */
export const PROBE_LIMIT = 4;

/** Что помнит прибор между нажатиями (до начала процедуры). Во время процедуры ток хранится в самой процедуре. */
export interface DeviceSettings {
  range: RangeMa;
  started: boolean; // нажимали «Старт» — таймер установки времени включён
  interval: number | null; // INFINITE (0) — «по часам врача», 10–30 — минуты, null — не выбрано
  circuit: boolean; // электрическая цепь замкнута, то есть пациент подключён (в демо считается подключённым, пока не «оборвали» цепь)
  probe: number; // сколько раз нажимали «+» без пациента
  ramp: Ramp | null; // плавный подъём тока до нужного значения (врач выбрал число, а прибор доводит ток сам)
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Плавное изменение тока: from → to, началось в момент at (мс). */
export interface Ramp {
  from: number;
  to: number;
  at: number;
}

/** Скорость плавного подъёма: 14 % диапазона в секунду — это 0,7 мА/с на диапазоне 5 мА и 7 мА/с на диапазоне 50 мА (как при удержании «+»). */
export const rampRate = (range: RangeMa) => range * 0.14;

/** Какой ток на выходе в момент now при плавном изменении. */
export function rampCurrent(ramp: Ramp, now: number, range: RangeMa): { value: number; done: boolean } {
  const delta = rampRate(range) * Math.max(0, (now - ramp.at) / 1000);
  const value = ramp.to >= ramp.from ? Math.min(ramp.to, ramp.from + delta) : Math.max(ramp.to, ramp.from - delta);
  return { value: round2(value), done: Math.abs(value - ramp.to) < 1e-9 };
}

/** Исходное состояние прибора (после включения и после кнопки «Стоп»). */
export const INITIAL_SETTINGS: DeviceSettings = { range: 5, started: false, interval: null, circuit: true, probe: 0, ramp: null };

/** «Стоп» возвращает прибор в исходное состояние, но электроды с пациента никто не снимал — цепь остаётся как есть. */
export const resetKeepCircuit = (s: DeviceSettings): DeviceSettings => ({ ...INITIAL_SETTINGS, circuit: s.circuit });

/** Звук, который издал бы прибор в ответ на нажатие. */
export type DeviceSound = 'short' | 'long' | 'finish' | null;

export type DeviceCommand = 'START' | 'TIME' | 'RANGE' | 'PLUS' | 'MINUS' | 'STOP' | 'SET_CURRENT' | 'PATIENT_CONNECT' | 'PATIENT_DISCONNECT';
export const COMMANDS: DeviceCommand[] = ['START', 'TIME', 'RANGE', 'PLUS', 'MINUS', 'STOP', 'SET_CURRENT', 'PATIENT_CONNECT', 'PATIENT_DISCONNECT'];

/**
 * Кнопка «Время»: следующее значение по кругу. После «Старт» горят все индикаторы мигая («по часам врача»),
 * 1-е нажатие → 10 мин, 2-е → 15, … 5-е → 30, 6-е → снова «по часам врача», 7-е → 10 и т. д.
 * allowed — что разрешено (0 — «по часам врача»).
 */
export function cycleInterval(current: number | null, allowed: number[]): number | null {
  const sequence = [INFINITE, ...INTERVALS].filter((v) => allowed.includes(v));
  if (sequence.length === 0) return null;
  const position = current ?? INFINITE;
  return sequence.find((v) => v > position) ?? sequence[0]!;
}

/** Кнопка «Диапазон»: 5 мА ↔ 50 мА. */
export const toggleRange = (r: RangeMa): RangeMa => (r === 5 ? 50 : 5);

/** Кнопки «+» и «−»: новое значение тока и признак, что дошли до предела. */
export function stepCurrent(current: number, range: RangeMa, direction: 1 | -1, fast: boolean, maxMa: number) {
  const step = STEP_MA[range] * (fast ? FAST_STEPS : 1);
  const top = Math.min(range, maxMa);
  const value = round2(Math.min(top, Math.max(0, current + direction * step)));
  return { value, atLimit: direction === 1 && value >= top - 1e-9 };
}

/**
 * Индикаторы времени (5 штук: 10, 15, 20, 25, 30 минут).
 *  — «Старт» не нажимали: все погашены;
 *  — «по часам врача» (или время ещё не выбрано): все мигают синхронно;
 *  — выбрано время: мигает выбранное, ниже — горят, выше — погашены;
 *  — идёт процедура: мигает индикатор, соответствующий оставшемуся времени (шаг 5 минут).
 *    Пример из инструкции: 20 мин → горят 10 и 15, мигает 20. Через 5 минут горит 10, мигает 15, 20 гаснет.
 */
export type LedState = 'off' | 'on' | 'blink';
export function timeLeds(started: boolean, interval: number | null, remainingSec: number | null): { min: number; state: LedState }[] {
  if (!started) return INTERVALS.map((min) => ({ min, state: 'off' as LedState }));
  if (interval === null || interval === INFINITE) return INTERVALS.map((min) => ({ min, state: 'blink' as LedState }));
  const blinkAt = remainingSec === null ? interval : Math.ceil(remainingSec / 60 / 5) * 5;
  return INTERVALS.map((min) => ({ min, state: min === blinkAt ? 'blink' : min < blinkAt ? 'on' : 'off' }));
}
