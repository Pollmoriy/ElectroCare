// Помощники для работы с датами. Неделя начинается с понедельника.

// Шаг сетки и формат времени берутся из «Настройки → Параметры приложения».
// Значения «живые»: после applyScheduleSettings все страницы расписания видят новые.
export let SLOT_MIN = 30; // шаг сетки расписания, минут (15, 30 или 60)
export let TIME_FORMAT: '24h' | '12h' = '24h';

export function applyScheduleSettings(slotMin: number, timeFormat: string) {
  SLOT_MIN = [15, 30, 60].includes(slotMin) ? slotMin : 30;
  TIME_FORMAT = timeFormat === '12h' ? '12h' : '24h';
}
export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const pad = (n: number) => String(n).padStart(2, '0');

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function addMonths(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(d.getDate(), last));
  return x;
}

export const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** «09:30» или «9:30 AM» — как выбрано в настройках */
export const formatTime = (d: Date | string) => {
  const x = typeof d === 'string' ? new Date(d) : d;
  if (TIME_FORMAT === '12h') {
    const h = x.getHours() % 12 === 0 ? 12 : x.getHours() % 12;
    return `${h}:${pad(x.getMinutes())} ${x.getHours() < 12 ? 'AM' : 'PM'}`;
  }
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

/** Подпись часа на шкале времени: «09:00» или «9 AM» */
export const formatHour = (h: number) => {
  if (TIME_FORMAT === '12h') return `${h % 12 === 0 ? 12 : h % 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
  return `${pad(h % 24)}:00`;
};

export const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

export const addMinutes = (d: Date, min: number) => new Date(d.getTime() + min * 60000);

/** Значение для <input type="date"> — «2026-12-15» */
export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Значение для <input type="time"> — «09:30» */
export const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`; // поле ввода всегда 24-часовое

/** Дата + время из двух полей ввода → Date (по местному времени). */
export function fromInputs(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, h ?? 0, min ?? 0, 0, 0);
}

/** «16 апреля 2026» */
export const formatLongDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

/** «вторник, 15 декабря» */
export function formatWeekdayDate(d: Date): string {
  const name = d.toLocaleDateString('ru-RU', { weekday: 'long' });
  return `${name}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Подпись периода в шапке календаря. */
export function formatPeriod(view: 'day' | 'week' | 'month', d: Date): string {
  if (view === 'day') return formatLongDate(d);
  if (view === 'month') return `${MONTHS_NOM[d.getMonth()]} ${d.getFullYear()}`;
  const from = startOfWeek(d);
  const to = addDays(from, 6);
  if (from.getMonth() === to.getMonth()) {
    return `${from.getDate()} – ${to.getDate()} ${MONTHS[to.getMonth()]} ${to.getFullYear()}`;
  }
  if (from.getFullYear() === to.getFullYear()) {
    return `${from.getDate()} ${MONTHS_SHORT[from.getMonth()]} – ${to.getDate()} ${MONTHS_SHORT[to.getMonth()]} ${to.getFullYear()}`;
  }
  return `${from.getDate()} ${MONTHS_SHORT[from.getMonth()]} ${from.getFullYear()} – ${to.getDate()} ${MONTHS_SHORT[to.getMonth()]} ${to.getFullYear()}`;
}

/** Какой период нужно загрузить с сервера: [от, до). */
export function rangeFor(view: 'day' | 'week' | 'month', d: Date): [Date, Date] {
  if (view === 'day') {
    const s = startOfDay(d);
    return [s, addDays(s, 1)];
  }
  if (view === 'week') {
    const s = startOfWeek(d);
    return [s, addDays(s, 7)];
  }
  // месяц показываем сеткой из 6 недель, начиная с понедельника
  const s = startOfWeek(new Date(d.getFullYear(), d.getMonth(), 1));
  return [s, addDays(s, 42)];
}

/** Ближайшее «круглое» время (кратно шагу сетки) не раньше текущего. */
export function nextSlot(now: Date): Date {
  const x = new Date(now);
  x.setSeconds(0, 0);
  const rest = x.getMinutes() % SLOT_MIN;
  if (rest !== 0 || now.getSeconds() > 0) x.setMinutes(x.getMinutes() + (SLOT_MIN - rest));
  return x;
}
