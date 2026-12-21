import { AlertTriangle, Check, Link2, Settings, Square, Unlink } from 'lucide-react';
import vytok from '../../assets/vytok.png';
import { devicesApi } from './devicesApi';
import RemotePanel from './RemotePanel';
import { deviceView, formatTime } from './statusMeta';
import TimerRing from './TimerRing';
import type { DeviceDto } from './types';
import { remainingNow, type DeviceItem } from './useDevices';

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
  const { session, assignment, remote } = device;
  const connected = device.connectionStatus === 'CONNECTED';
  const view = deviceView(device, connecting);

  const remaining = session ? remainingNow(item, now) : null;
  const params = session ?? assignment;

  const infinite = remote.infinite; // «по часам врача»: таймера нет — показываем, сколько прошло
  const ringTone = !connected ? 'gray' : session?.status === 'TIME_EXPIRED' ? 'red' : session?.status === 'PAUSED' ? 'orange' : 'blue';
  const ringCaption = session
    ? session.status === 'TIME_EXPIRED' ? 'время истекло'
      : session.status === 'PAUSED' ? 'обрыв цепи'
      : infinite ? 'по часам врача' : undefined
    : connected && remote.interval !== null && remote.interval > 0 ? 'время выбрано' : undefined;
  const chosenSec = remote.interval !== null && remote.interval > 0 ? remote.interval * 60 : 0;
  const ringTotal = session ? (infinite ? 0 : session.durationSec) : chosenSec;
  const ringRemaining = session
    ? infinite && remaining !== null ? session.durationSec - remaining : remaining
    : connected && chosenSec > 0 ? chosenSec : null;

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

        <TimerRing remainingSec={ringRemaining} totalSec={ringTotal} tone={ringTone} caption={ringCaption} fill={infinite && session ? 1 : undefined} />
      </div>

      <RemotePanel device={device} remainingSec={remaining} ageSec={Math.max(0, (now - item.at) / 1000)} onAction={onAction} />

      <div className="dev-actions">
        {!connected && (
          <button className="btn btn-primary" onClick={onConnect} disabled={connecting || busy}>
            {connecting ? 'Подключение…' : 'Подключить'}
          </button>
        )}

        {connected && !session &&
          (assignment ? (
            <button
              className="btn"
              onClick={() => onAction(() => devicesApi.unassign(device.id, assignment.appointmentId))}
              disabled={busy}
            >
              <Unlink size={16} /> Отвязать пациента
            </button>
          ) : (
            <button className="btn btn-primary" onClick={onAssign} disabled={busy}>
              <Link2 size={16} /> Привязать пациента
            </button>
          ))}

        {session?.status === 'TIME_EXPIRED' && (
          <button className="btn dev-btn-confirm" onClick={() => onAction(() => devicesApi.confirm(device.id))} disabled={busy}>
            <Check size={16} /> Подтвердить завершение
          </button>
        )}
        {session?.status === 'TIME_EXPIRED' && (
          <button className="btn btn-danger" onClick={() => onAction(() => devicesApi.stop(device.id))} disabled={busy}>
            <Square size={16} /> Не засчитывать
          </button>
        )}

        {connected && !session && (
          <button className="btn dev-actions-right" onClick={() => onAction(() => devicesApi.disconnect(device.id))} disabled={busy}>
            Отключить
          </button>
        )}
      </div>
    </section>
  );
}
