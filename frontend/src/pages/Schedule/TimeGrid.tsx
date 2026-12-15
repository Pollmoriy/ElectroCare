import { useEffect, useMemo, useRef } from 'react';
import { WEEKDAYS, addDays, isSameDay, minutesOfDay, startOfWeek } from './dateUtils';
import TimeColumn, { SLOT_H } from './TimeColumn';
import type { AppointmentDto, RoomDto } from './types';

interface Props {
  mode: 'day' | 'week';
  date: Date;
  now: Date;
  rooms: RoomDto[];
  appointments: AppointmentDto[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onSlot: (start: Date, roomId: number | null) => void;
  onPickDay: (d: Date) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Сетка времени: в режиме «День» колонки — кабинеты, в режиме «Неделя» — дни недели. */
export default function TimeGrid({ mode, date, now, rooms, appointments, selectedId, onSelect, onSlot, onPickDay }: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  // рабочий день 8:00–20:00; если есть записи за его пределами — расширяем
  const [startHour, endHour] = useMemo(() => {
    let s = 8;
    let e = 20;
    for (const a of appointments) {
      const d = new Date(a.startsAt);
      s = Math.min(s, d.getHours());
      e = Math.max(e, Math.ceil((minutesOfDay(d) + a.durationMin) / 60));
    }
    return [s, Math.min(e, 24)] as const;
  }, [appointments]);

  const days = useMemo(() => {
    const first = startOfWeek(date);
    return Array.from({ length: 7 }, (_, i) => addDays(first, i));
  }, [date]);

  const columns =
    mode === 'day'
      ? rooms.map((r) => ({ key: `r${r.id}`, title: r.name, day: date, roomId: r.id as number | null, today: false }))
      : days.map((d, i) => ({
          key: `d${i}`,
          title: `${WEEKDAYS[i]} ${d.getDate()}`,
          day: d,
          roomId: null as number | null,
          today: isSameDay(d, now),
        }));

  const dayKey = date.toDateString();
  // при открытии прокручиваем к нужному месту: сегодня — к текущему времени, иначе — к первой записи
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let targetMin = startHour * 60;
    const visible = appointments.filter((a) => (mode === 'day' ? isSameDay(new Date(a.startsAt), date) : true));
    const earliest = visible.length ? Math.min(...visible.map((a) => minutesOfDay(new Date(a.startsAt)))) : null;
    const showsToday = mode === 'day' ? isSameDay(date, now) : days.some((d) => isSameDay(d, now));
    if (showsToday) targetMin = Math.max(startHour * 60, minutesOfDay(now) - 60);
    else if (earliest !== null) targetMin = Math.max(startHour * 60, earliest - 30);
    el.scrollTop = ((targetMin - startHour * 60) / 30) * SLOT_H;
    // только при смене дня/режима — иначе страница «прыгала» бы при каждом обновлении
  }, [mode, dayKey]);

  if (columns.length === 0) {
    return <div className="sch-empty">В базе нет кабинетов — добавьте кабинеты, чтобы вести расписание.</div>;
  }

  const hours = Array.from({ length: (endHour - startHour) * 2 }, (_, i) => {
    const total = startHour * 60 + i * 30;
    return i % 2 === 0 ? `${pad(Math.floor(total / 60))}:00` : '';
  });

  return (
    <div className="sch-grid-wrap">
      <div className="sch-grid-head" style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(0, 1fr))` }}>
        <div />
        {columns.map((c) => (
          <button
            key={c.key}
            className={`sch-grid-title${c.today ? ' is-today' : ''}${mode === 'day' ? ' is-static' : ''}`}
            onClick={() => mode === 'week' && onPickDay(c.day)}
            title={mode === 'week' ? 'Открыть этот день' : undefined}
          >
            {c.title}
          </button>
        ))}
      </div>
      <div className="sch-grid-scroll" ref={scroller}>
        <div className="sch-grid-body" style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(0, 1fr))` }}>
          <div className="sch-hours">
            {hours.map((h, i) => (
              <div key={i} className="sch-hour" style={{ height: SLOT_H }}>
                {h && <span>{h}</span>}
              </div>
            ))}
          </div>
          {columns.map((c) => (
            <TimeColumn
              key={c.key}
              day={c.day}
              items={appointments.filter((a) => {
                const d = new Date(a.startsAt);
                if (!isSameDay(d, c.day)) return false;
                return mode === 'week' || a.room.id === c.roomId;
              })}
              startHour={startHour}
              endHour={endHour}
              now={now}
              selectedId={selectedId}
              showRoom={mode === 'week'}
              onSelect={onSelect}
              onSlot={(start) => onSlot(start, c.roomId)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
