import type { DeviceDto, SessionStatus } from './types';

export type BadgeTone = 'green' | 'blue' | 'orange' | 'gray' | 'red';

export interface StatusView {
  label: string;
  tone: BadgeTone;
}

// Подписи процедур — те же, что в types/index.ts (PROCEDURE_STATUS_LABELS), чтобы
// главная страница и «Устройства» говорили одинаково.
const SESSION_VIEW: Record<SessionStatus, StatusView> = {
  WAITING: { label: 'Ожидает', tone: 'blue' },
  CONNECTING: { label: 'Подключение', tone: 'orange' },
  READY: { label: 'Готово', tone: 'blue' },
  RUNNING: { label: 'Выполняется', tone: 'green' },
  PAUSED: { label: 'Обрыв цепи', tone: 'orange' }, // у прибора нет кнопки паузы: время останавливается только при обрыве цепи
  TIME_EXPIRED: { label: 'Время истекло', tone: 'red' },
  COMPLETED: { label: 'Завершено', tone: 'green' },
  STOPPED: { label: 'Остановлено', tone: 'gray' },
};

export const sessionView = (s: SessionStatus): StatusView => SESSION_VIEW[s];

/** Что показать в бейдже устройства: процедура → подключение → привязка. */
export function deviceView(d: DeviceDto, connecting: boolean): StatusView {
  if (d.session) return SESSION_VIEW[d.session.status];
  if (connecting) return { label: 'Подключение', tone: 'orange' };
  if (d.connectionStatus !== 'CONNECTED') return { label: 'Не подключено', tone: 'gray' };
  return d.assignment ? { label: 'Готово', tone: 'blue' } : { label: 'Свободно', tone: 'gray' };
}

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
