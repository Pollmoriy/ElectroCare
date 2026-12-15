import type { AppointmentDto } from './types';

export type Tone = 'blue' | 'teal' | 'green' | 'orange' | 'red';

export interface StatusView {
  label: string;
  tone: Tone;
}

/** Как показывать запись: цвет и подпись. Учитываем и состояние процедуры на аппарате. */
export function appointmentView(a: AppointmentDto): StatusView {
  switch (a.status) {
    case 'SCHEDULED':
      return { label: 'Запланировано', tone: 'blue' };
    case 'COMPLETED':
      return { label: 'Завершено', tone: 'green' };
    case 'MISSED':
      return { label: 'Пропущено', tone: 'red' };
    case 'CANCELED':
      return { label: 'Отменено', tone: 'red' };
    case 'IN_PROGRESS':
      if (a.sessionStatus === 'TIME_EXPIRED') return { label: 'Время истекло', tone: 'orange' };
      if (a.sessionStatus === 'PAUSED') return { label: 'Пауза', tone: 'orange' };
      if (a.sessionStatus === 'RUNNING') return { label: 'Идёт процедура', tone: 'teal' };
      return { label: 'В процессе', tone: 'teal' };
  }
}

/** Легенда над календарём (порядок = порядок показа). */
export const LEGEND: { key: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'MISSED'; label: string; tone: Tone }[] = [
  { key: 'SCHEDULED', label: 'Запланировано', tone: 'blue' },
  { key: 'IN_PROGRESS', label: 'В процессе', tone: 'teal' },
  { key: 'COMPLETED', label: 'Завершено', tone: 'green' },
  { key: 'MISSED', label: 'Пропущено', tone: 'red' },
];

export const initials = (fullName: string) =>
  fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
