import { Activity, AlertTriangle, Check, Link2, Pause, Play, Settings, Square, Timer, Unlink, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import vytok from '../../assets/vytok.png';
import { devicesApi } from './devicesApi';
import { deviceView, formatDateTime, formatTime, sessionView } from './statusMeta';
import TimerRing from './TimerRing';
import type { DeviceDto, HistoryItemDto } from './types';
import { remainingNow, type DeviceItem } from './useDevices';
import './DeviceLimits.css';

const show = (n: number) => String(n).replace('.', ',');

interface Props {
  item: DeviceItem;
  now: number;
  connecting: boolean;
  busy: boolean;
  onConnect: () => void;
  onAction: (action: () => Promise<DeviceDto>) => void;
  onEdit: () => void;
  onAssign: () => void;
}

export default function DeviceDetail({ item, now, connecting, busy, onConnect, onAction, onEdit, onAssign }: Props) {
  const { device } = item;
  const { session, assignment } = device;
  const connected = device.connectionStatus === 'CONNECTED';
  const view = deviceView(device, connecting);

  // Параметры, которые врач может поменять ПЕРЕД запуском. Стартуют со значений курса пациента.
  const [ma, setMa] = useState(String(assignment?.currentMa ?? ''));
  const [fMin, setFMin] = useState(String(assignment?.freqMinHz ?? ''));
  const [fMax, setFMax] = useState(String(assignment?.freqMaxHz ?? ''));
  const [minutes, setMinutes] = useState(assignment ? String(Math.min(Math.round(assignment.durationSec / 60), device.limits.maxDurationMin)) : '');

  // Другая запись или изменённые параметры курса/расписания → поля заполняются заново
  const assignmentKey = assignment
    ? `${assignment.appointmentId}:${assignment.currentMa}:${assignment.freqMinHz}:${assignment.freqMaxHz}:${assignment.durationSec}`
    : 'none';
  useEffect(() => {
    if (!assignment) return;
    setMa(String(assignment.currentMa));
    setFMin(String(assignment.freqMinHz));
    setFMax(String(assignment.freqMaxHz));
    setMinutes(String(Math.min(Math.round(assignment.durationSec / 60), device.limits.maxDurationMin)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentKey, device.limits.maxDurationMin]);

  // Проверка введённого: пределы из «Настроек» и длительность записи в расписании
  const limits = device.limits;
  const plannedMin = assignment ? Math.round(assignment.durationSec / 60) : 0;
  const maxMinutes = Math.min(limits.maxDurationMin, plannedMin);
  const errors: string[] = [];
  const maNum = Number(ma);
  const minutesNum = Number(minutes);
  if (!(ma !== '' && maNum >= limits.minCurrentMa && maNum <= limits.maxCurrentMa)) {
    errors.push(`Ток — от ${show(limits.minCurrentMa)} до ${show(limits.maxCurrentMa)} мА`);
  }
  if (!(Number(fMin) > 0 && Number(fMin) < Number(fMax))) errors.push('Частота «от» должна быть меньше частоты «до»');
  if (plannedMin > 0 && maxMinutes < limits.minDurationMin) {
    errors.push(`Запись в расписании на ${plannedMin} мин, а допустимое время — от ${limits.minDurationMin} мин. Измените длительность записи в «Расписании»`);
  } else if (!(minutes !== '' && Number.isInteger(minutesNum) && minutesNum >= limits.minDurationMin && minutesNum <= maxMinutes)) {
    errors.push(
      `Время — от ${limits.minDurationMin} до ${maxMinutes} мин` +
        (maxMinutes < limits.maxDurationMin ? ` (запись в расписании на ${plannedMin} мин)` : ''),
    );
  }

  // История процедур этого аппарата. Перечитываем, когда процедура поменялась.
  const [history, setHistory] = useState<HistoryItemDto[]>([]);
  const sessionKey = session ? `${session.id}:${session.status}` : 'none';
  useEffect(() => {
    let alive = true;
    devicesApi.history(device.id).then((h) => alive && setHistory(h)).catch(() => alive && setHistory([]));
    return () => {
      alive = false;
    };
  }, [device.id, sessionKey, assignment?.appointmentId]);

  const remaining = session ? remainingNow(item, now) : null;
  const params = session ?? assignment;
  const editable = connected && !session && !!assignment;

  const ringTone = !connected ? 'gray' : session?.status === 'TIME_EXPIRED' ? 'red' : session?.status === 'PAUSED' ? 'orange' : 'blue';
  const ringCaption = session
    ? session.status === 'PAUSED' ? 'пауза' : session.status === 'TIME_EXPIRED' ? 'время истекло' : undefined
    : connected && assignment ? 'готов к запуску' : undefined;
  const ringTotal = session ? session.durationSec : (Number(minutes) || 0) * 60;
  const ringRemaining = session ? remaining : connected && assignment ? ringTotal : null;

  const start = () =>
    onAction(() =>
      devicesApi.start(device.id, {
        appointmentId: assignment?.appointmentId,
        currentMa: Number(ma),
        freqMinHz: Number(fMin),
        freqMaxHz: Number(fMax),
        durationMin: Number(minutes),
      }),
    );

  return (
    <section className="card dev-detail">
      <header className="dev-detail-head">
        <h2>{device.name}</h2>
        <span className={`badge badge-${connected ? 'green' : 'gray'}`}>
          {connecting ? 'Подключение…' : connected ? 'Подключено' : 'Не подключено'}
        </span>
        <span className={`badge badge-${view.tone} dev-head-state`}>{view.label}</span>
        <button className="dev-icon-btn dev-head-gear" onClick={onEdit} aria-label="Настройки устройства">
          <Settings size={18} />
        </button>
      </header>

      {session?.status === 'TIME_EXPIRED' && (
        <div className="dev-alert" role="alert">
          <AlertTriangle size={18} />
          <span>
            Время процедуры истекло. Подойдите к пациенту, снимите аппарат и подтвердите завершение —
            только после этого процедура засчитается в курс.
          </span>
        </div>
      )}

      <div className="dev-detail-main">
        <img className="dev-photo" src={vytok} alt="Аппарат «Выток»" />

        <dl className="dev-facts">
          <dt>Идентификатор</dt>
          <dd>{device.code}</dd>
          <dt>Пациент</dt>
          <dd>{params ? params.patient.shortName : '—'}</dd>
          <dt>Кабинет</dt>
          <dd>{device.room?.name ?? '—'}</dd>
          {assignment && !session && (
            <>
              <dt>Запись</dt>
              <dd>
                {formatTime(assignment.startsAt)} · {assignment.procedureNumber} из {assignment.totalProcedures}
              </dd>
            </>
          )}
        </dl>

        <TimerRing remainingSec={ringRemaining} totalSec={ringTotal} tone={ringTone} caption={ringCaption} />
      </div>

      <div className="dev-params">
        <div className="dev-param">
          <Zap size={18} />
          <div>
            <span>Ток</span>
            {editable ? (
              <label className="dev-param-input">
                <input
                  type="number"
                  className={maNum < limits.minCurrentMa || maNum > limits.maxCurrentMa || ma === '' ? 'is-invalid' : undefined}
                  min={limits.minCurrentMa}
                  max={limits.maxCurrentMa}
                  step={0.5}
                  value={ma}
                  onChange={(e) => setMa(e.target.value)}
                />
                мА
              </label>
            ) : (
              <strong>{params ? `${params.currentMa} мА` : '—'}</strong>
            )}
          </div>
        </div>
        <div className="dev-param">
          <Activity size={18} />
          <div>
            <span>Диапазон</span>
            {editable ? (
              <label className="dev-param-input">
                <input type="number" min={1} value={fMin} onChange={(e) => setFMin(e.target.value)} />–
                <input type="number" min={1} value={fMax} onChange={(e) => setFMax(e.target.value)} />
                Гц
              </label>
            ) : (
              <strong>{params ? `${params.freqMinHz}–${params.freqMaxHz} Гц` : '—'}</strong>
            )}
          </div>
        </div>
        <div className="dev-param">
          <Timer size={18} />
          <div>
            <span>Таймер</span>
            {editable ? (
              <label className="dev-param-input">
                <input
                  type="number"
                  className={minutes === '' || minutesNum < limits.minDurationMin || minutesNum > maxMinutes ? 'is-invalid' : undefined}
                  min={limits.minDurationMin}
                  max={maxMinutes}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
                мин
              </label>
            ) : (
              <strong>{params ? `${Math.round(params.durationSec / 60)} мин` : '—'}</strong>
            )}
          </div>
        </div>
      </div>

      {editable && (
        <div className="dev-limits">
          {errors.length > 0 ? (
            <ul className="dev-limits-error" role="alert">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : (
            <p className="dev-limits-hint">
              Допустимо: ток {show(limits.minCurrentMa)}–{show(limits.maxCurrentMa)} мА · время {limits.minDurationMin}–{maxMinutes} мин
              {maxMinutes < limits.maxDurationMin ? ` (запись в расписании на ${plannedMin} мин)` : ''}
            </p>
          )}
        </div>
      )}

      <div className="dev-actions">
        {!connected && (
          <button className="btn btn-primary" onClick={onConnect} disabled={connecting || busy}>
            {connecting ? 'Подключение…' : 'Подключить'}
          </button>
        )}

        {connected && !session && (
          <>
            <button className="btn btn-primary" onClick={start} disabled={busy || !assignment || errors.length > 0}>
              <Play size={16} /> Запустить
            </button>
            {assignment ? (
              <button
                className="btn"
                onClick={() => onAction(() => devicesApi.unassign(device.id, assignment.appointmentId))}
                disabled={busy}
              >
                <Unlink size={16} /> Отвязать пациента
              </button>
            ) : (
              <button className="btn" onClick={onAssign} disabled={busy}>
                <Link2 size={16} /> Привязать пациента
              </button>
            )}
          </>
        )}

        {session?.status === 'RUNNING' && (
          <button className="btn" onClick={() => onAction(() => devicesApi.pause(device.id))} disabled={busy}>
            <Pause size={16} /> Пауза
          </button>
        )}
        {session?.status === 'PAUSED' && (
          <button className="btn btn-primary" onClick={() => onAction(() => devicesApi.resume(device.id))} disabled={busy}>
            <Play size={16} /> Продолжить
          </button>
        )}
        {session?.status === 'TIME_EXPIRED' && (
          <button className="btn dev-btn-confirm" onClick={() => onAction(() => devicesApi.confirm(device.id))} disabled={busy}>
            <Check size={16} /> Подтвердить завершение
          </button>
        )}
        {session && (session.status === 'RUNNING' || session.status === 'PAUSED' || session.status === 'TIME_EXPIRED') && (
          <button className="btn btn-danger" onClick={() => onAction(() => devicesApi.stop(device.id))} disabled={busy}>
            <Square size={16} /> {session.status === 'TIME_EXPIRED' ? 'Не засчитывать' : 'Остановить'}
          </button>
        )}

        {connected && !session && (
          <button className="btn dev-actions-right" onClick={() => onAction(() => devicesApi.disconnect(device.id))} disabled={busy}>
            Отключить
          </button>
        )}
      </div>

      <h3 className="dev-history-title">История устройства</h3>
      {history.length === 0 ? (
        <div className="dev-empty">На этом аппарате ещё не было процедур</div>
      ) : (
        <div className="dev-table-wrap">
          <table className="dev-table">
            <thead>
              <tr>
                <th>Дата и время</th>
                <th>Пациент</th>
                <th>Параметры</th>
                <th>Результат</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const v = sessionView(h.status);
                return (
                  <tr key={h.id}>
                    <td>{formatDateTime(h.startedAt ?? h.endedAt ?? new Date().toISOString())}</td>
                    <td>{h.patient.shortName}</td>
                    <td>
                      {h.currentMa} мА · {Math.max(1, Math.round(h.durationSec / 60))} мин
                    </td>
                    <td>
                      <span className={`badge badge-${v.tone}`}>{v.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
