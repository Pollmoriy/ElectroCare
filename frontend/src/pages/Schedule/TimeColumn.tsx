import { AlertTriangle, Plus } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { SLOT_MIN, addMinutes, formatTime, isSameDay, minutesOfDay } from './dateUtils';
import { appointmentView } from './statusMeta';
import type { AppointmentDto } from './types';

/** Высота одной клетки сетки, px: чем короче шаг, тем клетка ниже. */
export const slotH = () => (SLOT_MIN === 15 ? 56 : SLOT_MIN === 60 ? 100 : 80);

interface Placed {
  a: AppointmentDto;
  start: number;
  end: number;
  col: number;
  cols: number;
}

/** Если записи накладываются по времени — ставим их рядом, а не друг на друга. */
function place(items: AppointmentDto[]): Placed[] {
  const list: Placed[] = items
    .map((a) => {
      const start = minutesOfDay(new Date(a.startsAt));
      return { a, start, end: start + a.durationMin, col: 0, cols: 1 };
    })
    .sort((x, y) => x.start - y.start || y.end - x.end);

  let group: Placed[] = [];
  let groupEnd = -1;
  const flush = () => {
    const ends: number[] = [];
    for (const p of group) {
      let c = ends.findIndex((e) => e <= p.start);
      if (c === -1) {
        c = ends.length;
        ends.push(p.end);
      } else {
        ends[c] = p.end;
      }
      p.col = c;
    }
    for (const p of group) p.cols = ends.length;
    group = [];
  };
  for (const p of list) {
    if (group.length > 0 && p.start >= groupEnd) {
      flush();
      groupEnd = -1;
    }
    group.push(p);
    groupEnd = Math.max(groupEnd, p.end);
  }
  flush();
  return list;
}

interface Props {
  day: Date;
  items: AppointmentDto[];
  startHour: number;
  endHour: number;
  now: Date;
  selectedId: number | null;
  showRoom?: boolean;
  onSelect: (id: number) => void;
  onSlot: (start: Date) => void;
}

/** Одна колонка времени (кабинет в режиме «День» или день недели в режиме «Неделя»). */
export default function TimeColumn({ day, items, startHour, endHour, now, selectedId, showRoom, onSelect, onSlot }: Props) {
  const SLOT_H = slotH();
  const perHour = 60 / SLOT_MIN;
  const [hover, setHover] = useState<number | null>(null);
  const slots = ((endHour - startHour) * 60) / SLOT_MIN;
  const baseMin = startHour * 60;

  const slotStart = (idx: number) => {
    const d = new Date(day);
    d.setHours(0, 0, 0, 0);
    return addMinutes(d, baseMin + idx * SLOT_MIN);
  };
  const isPast = (idx: number) => addMinutes(slotStart(idx), SLOT_MIN).getTime() <= now.getTime();

  const move = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const idx = Math.floor((e.clientY - rect.top) / SLOT_H);
    setHover(idx >= 0 && idx < slots && !isPast(idx) ? idx : null);
  };

  const nowTop = isSameDay(day, now) ? ((minutesOfDay(now) - baseMin) / SLOT_MIN) * SLOT_H : null;

  return (
    <div
      className="sch-col"
      style={{ height: slots * SLOT_H }}
      onMouseMove={move}
      onMouseLeave={() => setHover(null)}
      onClick={() => hover !== null && onSlot(slotStart(hover))}
    >
      {Array.from({ length: slots }, (_, i) => (
        <div key={i} className={`sch-slot${i % perHour === 0 ? ' is-hour' : ''}${isPast(i) ? ' is-past' : ''}`} style={{ height: SLOT_H }} />
      ))}

      {hover !== null && (
        <div className="sch-ghost" style={{ top: hover * SLOT_H, height: SLOT_H }}>
          <Plus size={18} /> Записать на {formatTime(slotStart(hover))}
        </div>
      )}

      {place(items).map(({ a, start, col, cols }) => {
        const view = appointmentView(a);
        const top = ((start - baseMin) / SLOT_MIN) * SLOT_H;
        const height = Math.max(36, (a.durationMin / SLOT_MIN) * SLOT_H - 3);
        const compact = height < 64 || cols > 2;
        const noDevice = a.status === 'SCHEDULED' && !a.device;
        return (
          <button
            key={a.id}
            className={`sch-appt sch-tone-${view.tone}${a.id === selectedId ? ' is-selected' : ''}${compact ? ' is-compact' : ''}`}
            style={{ top, height, left: `calc(${(col / cols) * 100}% + 3px)`, width: `calc(${100 / cols}% - 6px)` }}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(a.id);
            }}
            title={`${a.patient.fullName}, ${formatTime(a.startsAt)}, ${a.procedureNumber} из ${a.totalProcedures}`}
          >
            <span className="sch-appt-name">
              {a.patient.shortName}
              {noDevice && <AlertTriangle size={15} className="sch-appt-warn" aria-label="Аппарат не назначен" />}
            </span>
            <span className="sch-appt-meta">
              {compact
                ? `${formatTime(a.startsAt)} · ${a.procedureNumber}/${a.totalProcedures}`
                : `${a.courseName} · ${a.procedureNumber} из ${a.totalProcedures}`}
            </span>
            {!compact && (
              <span className="sch-appt-meta">
                {formatTime(a.startsAt)}–{formatTime(addMinutes(new Date(a.startsAt), a.durationMin))}
                {showRoom ? ` · ${a.room.name}` : ''}
              </span>
            )}
          </button>
        );
      })}

      {nowTop !== null && nowTop >= 0 && nowTop <= slots * SLOT_H && <div className="sch-now" style={{ top: nowTop }} />}
    </div>
  );
}
