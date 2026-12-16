import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppointmentFormModal from './AppointmentFormModal';
import DetailsPanel from './DetailsPanel';
import MonthView from './MonthView';
import TimeGrid from './TimeGrid';
import { addDays, addMonths, formatPeriod, formatTime, nextSlot, rangeFor, startOfDay } from './dateUtils';
import { scheduleApi } from './scheduleApi';
import { LEGEND } from './statusMeta';
import { useSchedule } from './useSchedule';
import { useScheduleSettings } from './useScheduleSettings';
import type { AppointmentDto, ViewMode } from './types';
import './SchedulePage.css';

type ModalState =
  | null
  | { type: 'create'; start: Date; roomId: number | null }
  | { type: 'edit'; appointment: AppointmentDto };

const VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'day', label: 'День' },
  { id: 'week', label: 'Неделя' },
  { id: 'month', label: 'Месяц' },
];

// Страница «Расписание»: календарь (день / неделя / месяц), запись пациента, перенос и отмена.
export default function SchedulePage() {
  const navigate = useNavigate();
  useScheduleSettings(); // интервал сетки и формат времени из «Настройки»
  const [view, setView] = useState<ViewMode>('day');
  const [date, setDate] = useState(() => startOfDay(new Date()));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const [from, to] = useMemo(() => rangeFor(view, date), [view, date]);
  const { appointments, rooms, loading, error, reload } = useSchedule(from, to);

  // «сейчас» обновляем раз в 30 секунд — для линии текущего времени и прошедших клеток
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // сообщение об успехе исчезает само
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const selected = appointments.find((a) => a.id === selectedId) ?? null;

  const counts = useMemo(() => {
    const c = { SCHEDULED: 0, IN_PROGRESS: 0, COMPLETED: 0, MISSED: 0 };
    for (const a of appointments) if (a.status in c) c[a.status as keyof typeof c] += 1;
    return c;
  }, [appointments]);

  // ---------- навигация по датам ----------
  const shift = (dir: -1 | 1) => {
    setDate((d) => (view === 'day' ? addDays(d, dir) : view === 'week' ? addDays(d, 7 * dir) : addMonths(d, dir)));
    setSelectedId(null);
  };
  const goToday = () => {
    setDate(startOfDay(new Date()));
    setSelectedId(null);
  };
  const changeView = (v: ViewMode) => {
    setView(v);
    setSelectedId(null);
  };
  const openDay = (d: Date, appointmentId?: number) => {
    setDate(startOfDay(d));
    setView('day');
    setSelectedId(appointmentId ?? null);
  };

  // ---------- действия ----------
  const openCreate = useCallback(
    (start?: Date, roomId: number | null = null) => {
      setActionError(null);
      const base = start ?? (date.toDateString() === new Date().toDateString() ? nextSlot(new Date()) : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9, 0));
      setModal({ type: 'create', start: base, roomId });
    },
    [date],
  );

  const onSaved = async (a: AppointmentDto, message: string) => {
    setModal(null);
    setNotice(message);
    setActionError(null);
    setDate(startOfDay(new Date(a.startsAt)));
    if (view === 'month') setView('day');
    setSelectedId(a.id);
    await reload();
  };

  const cancel = async (a: AppointmentDto) => {
    setBusy(true);
    setActionError(null);
    try {
      await scheduleApi.cancel(a.id);
      setNotice(`Запись отменена: ${a.patient.shortName}, ${formatTime(a.startsAt)}`);
      setSelectedId(null);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Не удалось отменить запись');
    } finally {
      setBusy(false);
    }
  };

  const isToday = startOfDay(now).getTime() === date.getTime();

  return (
    <div className="sch-page">
      <div className="sch-head">
        <div>
          <h1 className="page-title">Расписание</h1>
          <p className="page-subtitle">Все назначенные процедуры</p>
        </div>
        <button className="btn btn-primary sch-create" onClick={() => openCreate()}>
          <Plus size={20} /> Записать на процедуру
        </button>
      </div>

      <div className="sch-toolbar">
        <div className="sch-seg" role="tablist" aria-label="Режим календаря">
          {VIEWS.map((v) => (
            <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'is-active' : ''} onClick={() => changeView(v.id)}>
              {v.label}
            </button>
          ))}
        </div>

        <div className="sch-nav">
          <button className="btn sch-nav-btn" onClick={() => shift(-1)} aria-label="Назад">
            <ChevronLeft size={20} />
          </button>
          <label className="sch-datepick" title="Выбрать дату">
            <CalendarDays size={20} />
            <span>{formatPeriod(view, date)}</span>
            <input
              type="date"
              value={`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`}
              onChange={(e) => {
                if (!e.target.value) return;
                const [y, m, d] = e.target.value.split('-').map(Number);
                setDate(new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1));
                setSelectedId(null);
              }}
              onClick={(e) => e.currentTarget.showPicker?.()}
              aria-label="Выбрать дату"
            />
          </label>
          <button className="btn sch-nav-btn" onClick={() => shift(1)} aria-label="Вперёд">
            <ChevronRight size={20} />
          </button>
          <button className="btn" onClick={goToday} disabled={view === 'day' && isToday}>
            Сегодня
          </button>
        </div>

        <ul className="sch-legend" aria-label="Статусы записей">
          {LEGEND.map((l) => (
            <li key={l.key}>
              <i className={`sch-dot sch-tone-${l.tone}`} /> {l.label}
              <b>{counts[l.key]}</b>
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <div className="sch-banner sch-banner-error" role="alert">
          Нет связи с сервером: {error}
        </div>
      )}
      {actionError && (
        <div className="sch-banner sch-banner-error" role="alert">
          {actionError}
        </div>
      )}
      {notice && (
        <div className="sch-banner sch-banner-ok" role="status">
          {notice}
        </div>
      )}

      <div className="sch-layout">
        <section className="card sch-calendar">
          {loading && appointments.length === 0 && <div className="sch-empty">Загрузка расписания…</div>}

          {!(loading && appointments.length === 0) && view === 'month' && (
            <MonthView date={date} now={now} appointments={appointments} onOpenDay={openDay} />
          )}

          {!(loading && appointments.length === 0) && view !== 'month' && (
            <>
              {appointments.length === 0 && !error && (
                <div className="sch-hint">
                  {view === 'day' ? 'На этот день записей нет.' : 'На эту неделю записей нет.'} Нажмите на свободное время в календаре, чтобы записать пациента.
                </div>
              )}
              <TimeGrid
                mode={view}
                date={date}
                now={now}
                rooms={rooms}
                appointments={appointments}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onSlot={(start, roomId) => openCreate(start, roomId)}
                onPickDay={(d) => openDay(d)}
              />
            </>
          )}
        </section>

        <DetailsPanel
          appointment={selected}
          busy={busy}
          onCreate={() => openCreate()}
          onEdit={(a) => {
            setActionError(null);
            setModal({ type: 'edit', appointment: a });
          }}
          onCancel={cancel}
          onOpenDevice={() => navigate('/devices')}
        />
      </div>

      {modal && (
        <AppointmentFormModal
          mode={modal.type}
          start={modal.type === 'edit' ? new Date(modal.appointment.startsAt) : modal.start}
          roomId={modal.type === 'create' ? modal.roomId : modal.appointment.room.id}
          appointment={modal.type === 'edit' ? modal.appointment : undefined}
          rooms={rooms}
          appointments={appointments}
          onClose={() => setModal(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}

