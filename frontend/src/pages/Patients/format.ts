import type { CourseDto } from './types';

const MONTHS_RU_DATE = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** «1985-05-12» → «12.05.1985» (без сдвига по часовому поясу) */
export function formatBirthDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}`;
}

/** ISO-время → «14.12.2026» */
export function formatDate(iso: string | null): string {
  return iso ? MONTHS_RU_DATE.format(new Date(iso)) : '—';
}

/** ISO-время → «14.12.2026 09:15» */
export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return `${MONTHS_RU_DATE.format(d)} ${time}`;
}

/** 21 → «21 год», 35 → «35 лет» */
export function ageText(age: number): string {
  const last = age % 10;
  const last2 = age % 100;
  if (last2 >= 11 && last2 <= 14) return `${age} лет`;
  if (last === 1) return `${age} год`;
  if (last >= 2 && last <= 4) return `${age} года`;
  return `${age} лет`;
}

/** 1 → «1 процедура», 3 → «3 процедуры», 5 → «5 процедур» */
export function proceduresText(n: number): string {
  const last = n % 10;
  const last2 = n % 100;
  if (last2 >= 11 && last2 <= 14) return `${n} процедур`;
  if (last === 1) return `${n} процедура`;
  if (last >= 2 && last <= 4) return `${n} процедуры`;
  return `${n} процедур`;
}

export const formatMa = (v: number) => String(v).replace('.', ',');

export const paramsText = (c: { currentMa: number; freqMinHz: number; freqMaxHz: number; durationMin: number }) =>
  `${formatMa(c.currentMa)} мА · ${c.freqMinHz}–${c.freqMaxHz} Гц · ${c.durationMin} мин`;

/** Что писать в колонке «Активный курс» */
export function courseLabel(c: CourseDto | null): { text: string; tone: 'normal' | 'muted' } {
  if (!c) return { text: 'Нет курса', tone: 'muted' };
  if (c.status === 'COMPLETED') return { text: 'Завершён', tone: 'normal' };
  if (c.status === 'CANCELED') return { text: 'Прекращён', tone: 'muted' };
  return { text: c.name, tone: 'normal' };
}

export const progressPercent = (c: { completedProcedures: number; totalProcedures: number }) =>
  c.totalProcedures > 0 ? Math.min(100, Math.round((c.completedProcedures / c.totalProcedures) * 100)) : 0;
