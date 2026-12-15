import { AlertTriangle, CalendarClock, CalendarX, Clock, Cpu, DoorOpen, Layers, Play } from 'lucide-react';
import { useState } from 'react';
import { addMinutes, formatTime, formatWeekdayDate } from './dateUtils';
import { appointmentView, initials } from './statusMeta';
import type { AppointmentDto } from './types';

interface Props {
  appointment: AppointmentDto | null;
  busy: boolean;
  onEdit: (a: AppointmentDto) => void;
  onCancel: (a: AppointmentDto) => void;
  onOpenDevice: (a: AppointmentDto) => void;
  onCreate: () => void;
}

/** Правая панель: что за запись выбрана и что с ней можно сделать. */
export default function DetailsPanel({ appointment: a, busy, onEdit, onCancel, onOpenDevice, onCreate }: Props) {
  const [confirming, setConfirming] = useState<number | null>(null);

  if (!a) {
    return (
      <aside className="card sch-panel">
        <h2 className="sch-panel-title">Информация о записи</h2>
        <div className="sch-panel-empty">
          <CalendarClock size={40} />
          <p>Выберите запись в календаре, чтобы увидеть подробности.</p>
          <p className="sch-muted">Чтобы записать пациента, нажмите на свободное время в календаре или на кнопку ниже.</p>
          <button className="btn btn-primary" onClick={onCreate}>
            Записать на процедуру
          </button>
        </div>
      </aside>
    );
  }

  const view = appointmentView(a);
  const start = new Date(a.startsAt);
  const end = addMinutes(start, a.durationMin);
  const percent = a.totalProcedures > 0 ? Math.round((a.procedureNumber / a.totalProcedures) * 100) : 0;
  const canChange = a.status === 'SCHEDULED' || a.status === 'MISSED';
  const confirmingThis = confirming === a.id;

  return (
    <aside className="card sch-panel">
      <h2 className="sch-panel-title">Информация о записи</h2>

      <div className="sch-person">
        <div className="sch-avatar">{initials(a.patient.fullName)}</div>
        <div>
          <div className="sch-person-name">{a.patient.shortName}</div>
          <div className="sch-muted">{a.patient.fullName}</div>
        </div>
      </div>

      <span className={`badge sch-badge sch-badge-${view.tone}`}>{view.label}</span>

      <ul className="sch-facts">
        <li>
          <Clock size={20} />
          <span>
            <b>{formatTime(start)} – {formatTime(end)}</b>
            <small>{formatWeekdayDate(start)}</small>
          </span>
        </li>
        <li>
          <DoorOpen size={20} />
          <span>
            <b>{a.room.name}</b>
          </span>
        </li>
        <li>
          <Layers size={20} />
          <span>
            <b>{a.courseName}</b>
            <small>{a.procedureNumber} из {a.totalProcedures} процедур</small>
          </span>
        </li>
        <li>
          <Cpu size={20} />
          <span>
            {a.device ? (
              <>
                <b>{a.device.name}</b>
                <small>{a.device.code}</small>
              </>
            ) : (
              <b className={a.status === 'SCHEDULED' ? 'sch-warn-text' : ''}>Аппарат не назначен</b>
            )}
          </span>
        </li>
      </ul>

      <div className="sch-progress" aria-label={`Курс: ${a.procedureNumber} из ${a.totalProcedures}`}>
        <div style={{ width: `${percent}%` }} />
      </div>

      {a.status === 'SCHEDULED' && !a.device && (
        <div className="sch-note sch-note-warn">
          <AlertTriangle size={18} />
          <span>Аппарат не назначен. Нажмите «Перенести / изменить», чтобы выбрать аппарат.</span>
        </div>
      )}
      {a.status === 'IN_PROGRESS' && (
        <div className="sch-note">
          <Play size={18} />
          <span>Процедура идёт. Управлять ею и подтверждать завершение нужно на странице «Устройства».</span>
        </div>
      )}
      {a.status === 'MISSED' && (
        <div className="sch-note sch-note-warn">
          <AlertTriangle size={18} />
          <span>Пациент не пришёл на процедуру. Её можно записать заново на другое время.</span>
        </div>
      )}

      <div className="sch-panel-actions">
        {a.device && (a.status === 'SCHEDULED' || a.status === 'IN_PROGRESS') && (
          <button className="btn btn-primary" onClick={() => onOpenDevice(a)}>
            <Play size={18} /> Управление аппаратом
          </button>
        )}
        {canChange && (
          <button className="btn" onClick={() => onEdit(a)} disabled={busy}>
            <CalendarClock size={18} /> {a.status === 'MISSED' ? 'Записать заново' : 'Перенести / изменить'}
          </button>
        )}
        {a.status === 'SCHEDULED' &&
          (confirmingThis ? (
            <div className="sch-confirm" role="alertdialog">
              <p>Отменить запись? Процедура не будет засчитана в курс.</p>
              <div>
                <button className="btn btn-danger" onClick={() => onCancel(a)} disabled={busy}>
                  Да, отменить
                </button>
                <button className="btn" onClick={() => setConfirming(null)}>
                  Нет
                </button>
              </div>
            </div>
          ) : (
            <button className="btn sch-btn-danger-outline" onClick={() => setConfirming(a.id)} disabled={busy}>
              <CalendarX size={18} /> Отменить запись
            </button>
          ))}
      </div>
    </aside>
  );
}
