import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { appointmentView, badgeClass, formatDayMonth, formatTime } from './format';
import type { AppointmentDto } from './types';

interface Props {
  appointments: AppointmentDto[];
  day: Date;
  isToday: boolean;
  now: number;
  onOpenSchedule: () => void;
}

type View = 'all' | 'left';

export default function TodaySchedule({ appointments, day, isToday, now, onOpenSchedule }: Props) {
  const [view, setView] = useState<View>('all');

  const rows = useMemo(() => {
    const sorted = [...appointments].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime() || a.room.name.localeCompare(b.room.name),
    );
    return view === 'left' ? sorted.filter((a) => a.status === 'SCHEDULED' || a.status === 'IN_PROGRESS') : sorted;
  }, [appointments, view]);

  // Подсвечиваем ближайшую запись: идущую сейчас или первую из ожидающих
  const nextId = useMemo(() => {
    if (!isToday) return null;
    const live = rows.find((a) => a.status === 'IN_PROGRESS');
    if (live) return live.id;
    const upcoming = rows.find((a) => a.status === 'SCHEDULED' && new Date(a.startsAt).getTime() + a.durationMin * 60000 > now);
    return upcoming?.id ?? null;
  }, [rows, isToday, now]);

  return (
    <section className="card dash-block">
      <div className="dash-block-head">
        <h2>{isToday ? 'Расписание на сегодня' : `Расписание на ${formatDayMonth(day)}`}</h2>
        <div className="dash-block-tools">
          <div className="dash-seg" role="tablist" aria-label="Какие записи показывать">
            <button role="tab" aria-selected={view === 'all'} className={view === 'all' ? 'is-active' : undefined} onClick={() => setView('all')}>
              Весь день
            </button>
            <button role="tab" aria-selected={view === 'left'} className={view === 'left' ? 'is-active' : undefined} onClick={() => setView('left')}>
              Осталось
            </button>
          </div>
          <button className="dash-link" onClick={onOpenSchedule}>
            Открыть <ArrowRight size={18} />
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="dash-empty">
          <p>{appointments.length === 0 ? 'На этот день записей нет.' : 'Все записи на этот день уже обработаны.'}</p>
          <button className="btn" onClick={onOpenSchedule}>
            Записать пациента
          </button>
        </div>
      ) : (
        <table className="dash-table">
          <thead>
            <tr>
              <th>Время</th>
              <th>Пациент</th>
              <th>Кабинет · устройство</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const v = appointmentView(a);
              const muted = a.status === 'CANCELED';
              return (
                <tr key={a.id} className={`dash-row is-static${a.id === nextId ? ' is-next' : ''}${muted ? ' is-muted' : ''}`}>
                  <td className="dash-time">{formatTime(a.startsAt)}</td>
                  <td>
                    <div className="dash-name">{a.patient.shortName}</div>
                    <div className="dash-sub">
                      {a.procedureNumber}-я процедура из {a.totalProcedures}
                    </div>
                  </td>
                  <td>
                    <div>{a.room.name}</div>
                    {a.device ? (
                      <div className="dash-sub">{a.device.code}</div>
                    ) : a.status === 'SCHEDULED' ? (
                      <div className="dash-sub is-warn">аппарат не назначен</div>
                    ) : null}
                  </td>
                  <td>
                    <span className={badgeClass(v.tone)}>{v.label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
