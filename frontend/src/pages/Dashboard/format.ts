import type { AppointmentDto, DeviceDto, SessionStatus } from './types';

// ---------- даты ----------
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = (n: number) => String(n).padStart(2, '0');

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromDateInput = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** «16 апреля 2025» */
export const formatLongDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
/** «16 апреля» */
export const formatDayMonth = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
/** ISO → «09:30» */
export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

// ---------- таймер ----------
/** 754 → «12:34» */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

export const formatMa = (v: number) => String(v).replace('.', ',');
/** Режим «по часам врача» хранится как процедура на 4 часа (страховка) — на экране показываем как «по часам врача». */
export const INFINITE_SEC = 4 * 3600;
export const isInfinite = (s: { durationSec: number } | null | undefined) => !!s && s.durationSec >= INFINITE_SEC;

/** Параметры: у назначенной записи — только ток (время врач выбирает на приборе), у идущей процедуры — ток и время. */
export const paramsShort = (p: { currentMa: number; durationSec: number; status?: string }) => {
  if (!p.status) return `${formatMa(p.currentMa)} мА`;
  const time = isInfinite(p) ? 'по часам врача' : `${Math.round(p.durationSec / 60)} мин`;
  return `${formatMa(p.currentMa)} мА · ${time}`;
};

// ---------- статусы ----------
export type Tone = 'green' | 'blue' | 'teal' | 'orange' | 'gray' | 'red';
export interface StatusView {
  label: string;
  tone: Tone;
}

// Подписи те же, что на странице «Устройства» (devices/statusMeta.ts), чтобы разделы говорили одинаково.
const SESSION_VIEW: Record<SessionStatus, StatusView> = {
  WAITING: { label: 'Ожидает', tone: 'blue' },
  CONNECTING: { label: 'Подключение', tone: 'orange' },
  READY: { label: 'Готово', tone: 'blue' },
  RUNNING: { label: 'Выполняется', tone: 'green' },
  PAUSED: { label: 'Обрыв цепи', tone: 'orange' }, // у прибора нет паузы: время останавливается только при обрыве цепи
  TIME_EXPIRED: { label: 'Время истекло', tone: 'red' },
  COMPLETED: { label: 'Завершено', tone: 'green' },
  STOPPED: { label: 'Остановлено', tone: 'gray' },
};

export function deviceView(d: DeviceDto): StatusView {
  if (d.session) return SESSION_VIEW[d.session.status];
  if (d.connectionStatus === 'CONNECTING') return { label: 'Подключение', tone: 'orange' };
  if (d.connectionStatus !== 'CONNECTED') return { label: 'Не подключено', tone: 'gray' };
  return d.assignment ? { label: 'Готово', tone: 'blue' } : { label: 'Свободно', tone: 'gray' };
}

/** Статус записи в расписании (так же, как на странице «Расписание»). */
export function appointmentView(a: AppointmentDto): StatusView {
  switch (a.status) {
    case 'SCHEDULED':
      return { label: 'Запланировано', tone: 'blue' };
    case 'COMPLETED':
      return { label: 'Завершено', tone: 'green' };
    case 'MISSED':
      return { label: 'Пропущено', tone: 'red' };
    case 'CANCELED':
      return { label: 'Отменено', tone: 'gray' };
    case 'IN_PROGRESS':
      if (a.sessionStatus === 'TIME_EXPIRED') return { label: 'Время истекло', tone: 'red' };
      if (a.sessionStatus === 'PAUSED') return { label: 'Обрыв цепи', tone: 'orange' };
      if (a.sessionStatus === 'RUNNING') return { label: 'Выполняется', tone: 'green' };
      return { label: 'В процессе', tone: 'teal' };
  }
}

export const badgeClass = (tone: Tone) => `badge badge-${tone}`;

/** Как срочно нужно внимание врача: меньше — важнее. Аппараты без пациента сюда не попадают. */
export function urgency(d: DeviceDto): number | null {
  const s = d.session?.status;
  if (s === 'TIME_EXPIRED') return 0;
  if (s === 'RUNNING') return 1;
  if (s === 'PAUSED') return 2;
  if (d.session) return 3;
  if (d.assignment) return d.connectionStatus === 'CONNECTED' ? 4 : 5;
  return null;
}

export const patientOf = (d: DeviceDto) => d.session?.patient.shortName ?? d.assignment?.patient.shortName ?? null;
export const paramsOf = (d: DeviceDto) => d.session ?? d.assignment ?? null;
