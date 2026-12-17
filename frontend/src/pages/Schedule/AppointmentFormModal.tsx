import { AlertTriangle, Check, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addMinutes, formatTime, fromInputs, toDateInput, toTimeInput } from './dateUtils';
import { scheduleApi } from './scheduleApi';
import ScheduleModal from './ScheduleModal';
import type { AppointmentDto, FormOptionsDto, PatientOptionDto, RoomDto } from './types';

interface Props {
  /** create — новая запись, edit — перенос / изменение существующей */
  mode: 'create' | 'edit';
  /** Предзаполнение: время и кабинет из клика по календарю, либо редактируемая запись */
  start: Date;
  roomId: number | null;
  appointment?: AppointmentDto;
  rooms: RoomDto[];
  /** Загруженные записи — чтобы сразу показать, какие аппараты заняты */
  appointments: AppointmentDto[];
  onClose: () => void;
  onSaved: (a: AppointmentDto, message: string) => void;
}

export default function AppointmentFormModal({ mode, start, roomId: initialRoom, appointment, rooms, appointments, onClose, onSaved }: Props) {
  const editing = mode === 'edit' && appointment;

  const [options, setOptions] = useState<FormOptionsDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<PatientOptionDto | null>(null);
  const [date, setDate] = useState(toDateInput(start));
  const [time, setTime] = useState(toTimeInput(start));
  const [duration, setDuration] = useState(appointment?.durationMin ?? 15);
  const [roomId, setRoomId] = useState<number | null>(appointment?.room.id ?? initialRoom ?? rooms[0]?.id ?? null);
  const [deviceId, setDeviceId] = useState<number | null>(appointment?.device?.id ?? null);
  const [deviceTouched, setDeviceTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    scheduleApi
      .options()
      .then(setOptions)
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Не удалось загрузить данные'));
  }, []);

  const startAt = useMemo(() => (date && time ? fromInputs(date, time) : null), [date, time]);
  const endAt = startAt ? addMinutes(startAt, duration) : null;

  const roomDevices = useMemo(() => (options?.devices ?? []).filter((d) => d.roomId === roomId), [options, roomId]);

  /** Аппараты, которые в выбранное время уже заняты другой записью. */
  const busy = useMemo(() => {
    const set = new Set<number>();
    if (!startAt || !endAt) return set;
    for (const a of appointments) {
      if (a.id === appointment?.id || !a.device) continue;
      if (a.status !== 'SCHEDULED' && a.status !== 'IN_PROGRESS') continue;
      const s = new Date(a.startsAt).getTime();
      const e = s + a.durationMin * 60000;
      if (s < endAt.getTime() && e > startAt.getTime()) set.add(a.device.id);
    }
    return set;
  }, [appointments, appointment, startAt, endAt]);

  // Аппарат подбирается сам: первый свободный в кабинете. Врач может выбрать другой или «без аппарата».
  useEffect(() => {
    if (!options) return;
    const valid = deviceId !== null && roomDevices.some((d) => d.id === deviceId) && !busy.has(deviceId);
    if (valid || (deviceTouched && deviceId === null)) return;
    setDeviceId(roomDevices.find((d) => !busy.has(d.id))?.id ?? null);
  }, [options, roomDevices, busy, deviceId, deviceTouched]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (options?.patients ?? []).filter((p) => !q || p.fullName.toLowerCase().includes(q)).slice(0, 8);
  }, [options, query]);

  const minDur = options?.limits.minDurationMin ?? 1;
  const maxDur = options?.limits.maxDurationMin ?? 60;

  const choose = (p: PatientOptionDto) => {
    setPicked(p);
    setDuration(Math.min(maxDur, Math.max(minDur, p.durationMin))); // подгоняем под пределы из «Настроек»
    setError(null);
  };

  const submit = async () => {
    setError(null);
    if (!editing && !picked) return setError('Выберите пациента');
    if (roomId === null) return setError('Выберите кабинет');
    if (!startAt) return setError('Укажите дату и время');
    if (!Number.isInteger(duration) || duration < minDur || duration > maxDur) {
      return setError(`Длительность процедуры — от ${minDur} до ${maxDur} мин (пределы задаются в «Настройки → Устройства»)`);
    }

    setSaving(true);
    try {
      if (editing) {
        const saved = await scheduleApi.update(appointment.id, { startsAt: startAt.toISOString(), durationMin: duration, roomId, deviceId });
        onSaved(saved, 'Запись изменена');
      } else if (picked) {
        const saved = await scheduleApi.create({
          patientId: picked.patientId,
          courseId: picked.courseId,
          roomId,
          deviceId,
          startsAt: startAt.toISOString(),
          durationMin: duration,
        });
        onSaved(saved, `Записано: ${saved.patient.shortName}, ${formatTime(saved.startsAt)}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить');
      setSaving(false);
    }
  };

  return (
    <ScheduleModal title={editing ? 'Перенести / изменить запись' : 'Записать на процедуру'} onClose={onClose}>
      <div className="sch-form">
        {/* ---- пациент ---- */}
        <section>
          <h4>1. Пациент</h4>
          {editing ? (
            <div className="sch-picked">
              <b>{appointment.patient.fullName}</b>
              <span>
                Процедура {appointment.procedureNumber} из {appointment.totalProcedures} · {appointment.courseName}
              </span>
            </div>
          ) : picked ? (
            <div className="sch-picked">
              <div>
                <b>{picked.fullName}</b>
                <span>
                  Процедура {picked.procedureNumber} из {picked.totalProcedures} · {picked.courseName}
                </span>
              </div>
              <button type="button" className="sch-link" onClick={() => setPicked(null)}>
                Выбрать другого
              </button>
            </div>
          ) : (
            <>
              <label className="sch-search">
                <Search size={18} />
                <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Начните вводить фамилию…" />
              </label>
              {!options && !loadError && <p className="sch-muted">Загрузка…</p>}
              {loadError && <div className="sch-error">{loadError}</div>}
              {options && matches.length === 0 && (
                <p className="sch-muted">
                  {options.patients.length === 0
                    ? 'Нет пациентов с активным курсом. Добавьте пациента и курс в разделе «Пациенты».'
                    : 'Никого не найдено'}
                </p>
              )}
              <ul className="sch-pick-list">
                {matches.map((p) => (
                  <li key={`${p.patientId}-${p.courseId}`}>
                    <button type="button" className="sch-pick" onClick={() => choose(p)}>
                      <b>{p.fullName}</b>
                      <span>
                        Процедура {p.procedureNumber} из {p.totalProcedures} · {p.courseName}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* ---- когда и где ---- */}
        <section>
          <h4>2. Когда</h4>
          <div className="sch-row">
            <label>
              Дата
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label>
              Время начала
              <input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label>
              Длительность, мин
              <input type="number" min={minDur} max={maxDur} step={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
            </label>
          </div>
          {endAt && <p className="sch-muted">Закончится в {formatTime(endAt)}</p>}
          {options && (
            <p className="sch-muted">
              Допустимая длительность - от {minDur} до {maxDur} мин. Именно столько времени можно поставить на аппарате.
            </p>
          )}
        </section>

        <section>
          <h4>3. Кабинет</h4>
          <div className="sch-chips">
            {rooms.map((r) => (
              <button key={r.id} type="button" className={`sch-chip${roomId === r.id ? ' is-active' : ''}`} onClick={() => setRoomId(r.id)}>
                {roomId === r.id && <Check size={16} />} {r.name}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h4>4. Аппарат</h4>
          <select
            value={deviceId ?? ''}
            onChange={(e) => {
              setDeviceTouched(true);
              setDeviceId(e.target.value === '' ? null : Number(e.target.value));
            }}
          >
            <option value="">Без аппарата (назначить позже)</option>
            {roomDevices.map((d) => (
              <option key={d.id} value={d.id} disabled={busy.has(d.id)}>
                {d.name} ({d.code}){busy.has(d.id) ? ' — занят в это время' : ''}
              </option>
            ))}
          </select>
          {options && roomDevices.length === 0 && <p className="sch-muted">В этом кабинете нет аппаратов. Их можно добавить на странице «Устройства».</p>}
          {options && roomDevices.length > 0 && roomDevices.every((d) => busy.has(d.id)) && (
            <p className="sch-warn-text">
              <AlertTriangle size={16} /> Все аппараты кабинета заняты — выберите другое время или кабинет.
            </p>
          )}
        </section>

        {error && (
          <div className="sch-error" role="alert">
            {error}
          </div>
        )}

        <div className="sch-modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={saving || (!editing && !picked)}>
            {saving ? 'Сохранение…' : editing ? 'Сохранить' : 'Записать'}
          </button>
        </div>
      </div>
    </ScheduleModal>
  );
}
