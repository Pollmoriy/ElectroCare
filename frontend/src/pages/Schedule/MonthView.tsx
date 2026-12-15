import { WEEKDAYS, addDays, formatTime, isSameDay, rangeFor } from './dateUtils';
import { appointmentView } from './statusMeta';
import type { AppointmentDto } from './types';

interface Props {
  date: Date;
  now: Date;
  appointments: AppointmentDto[];
  onOpenDay: (d: Date, appointmentId?: number) => void;
}

const MAX_LINES = 3;

/** Месяц: сетка 6 недель. Клик по дню или записи открывает этот день. */
export default function MonthView({ date, now, appointments, onOpenDay }: Props) {
  const [first] = rangeFor('month', date);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));

  return (
    <div className="sch-month">
      <div className="sch-month-head">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="sch-month-grid">
        {cells.map((d) => {
          const items = appointments.filter((a) => isSameDay(new Date(a.startsAt), d));
          const outside = d.getMonth() !== date.getMonth();
          const today = isSameDay(d, now);
          return (
            <div
              key={d.toISOString()}
              className={`sch-day${outside ? ' is-outside' : ''}${today ? ' is-today' : ''}`}
              onClick={() => onOpenDay(d)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onOpenDay(d)}
            >
              <div className="sch-day-num">
                <span>{d.getDate()}</span>
                {items.length > 0 && <span className="sch-day-count">{items.length}</span>}
              </div>
              {items.slice(0, MAX_LINES).map((a) => (
                <button
                  key={a.id}
                  className={`sch-mini sch-tone-${appointmentView(a).tone}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDay(d, a.id);
                  }}
                >
                  <b>{formatTime(a.startsAt)}</b> {a.patient.shortName}
                </button>
              ))}
              {items.length > MAX_LINES && <div className="sch-more">ещё {items.length - MAX_LINES}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
