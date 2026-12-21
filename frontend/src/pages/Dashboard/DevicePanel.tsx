import { Check, ExternalLink, Square } from 'lucide-react';
import TimerRing from './TimerRing';
import { badgeClass, formatMa, deviceView, isInfinite, paramsOf } from './format';
import { remainingNow } from './useDashboard';
import type { DeviceItem } from './types';

interface Props {
  item: DeviceItem;
  now: number;
  busy: boolean;
  onPause?: () => void; // у прибора нет паузы — оставлено, чтобы не менять главную страницу
  onResume?: () => void;
  onStop: () => void;
  onConfirm: () => void;
  onOpenDevices: () => void;
}

const connectionView = (c: string) =>
  c === 'CONNECTED' ? { label: 'Подключено', tone: 'green' as const }
  : c === 'CONNECTING' ? { label: 'Подключение…', tone: 'orange' as const }
  : { label: 'Не подключено', tone: 'gray' as const };

/** Панель управления выбранным аппаратом (раздел 4.1 ТЗ). Запуск и настройка параметров — в «Устройствах». */
export default function DevicePanel({ item, now, busy, onStop, onConfirm, onOpenDevices }: Props) {
  const d = item.device;
  const s = d.session;
  const a = d.assignment;
  const conn = connectionView(d.connectionStatus);
  const params = paramsOf(d);
  const patient = s?.patient.shortName ?? a?.patient.shortName ?? null;

  const ringTone = !s ? 'gray' : s.status === 'TIME_EXPIRED' ? 'red' : s.status === 'PAUSED' ? 'orange' : s.status === 'RUNNING' ? 'blue' : 'gray';
  const infinite = isInfinite(s); // «по часам врача»: таймера нет — показываем, сколько прошло
  const remaining = s ? (infinite ? s.durationSec - remainingNow(item, now) : remainingNow(item, now)) : null;
  const total = s ? (infinite ? 0 : s.durationSec) : 0;
  const view = deviceView(d);

  return (
    <section className="card dash-block dash-panel">
      <div className="dash-block-head">
        <h2>
          <span className="dash-muted dash-h2-small">Устройство</span> {d.code}
        </h2>
        <div className="dash-block-tools">
          <span className={badgeClass(conn.tone)}>{conn.label}</span>
          <button className="dash-icon-btn" title="Настройки устройства" aria-label="Открыть в разделе «Устройства»" onClick={onOpenDevices}>
            <ExternalLink size={20} />
          </button>
        </div>
      </div>

      <div className="dash-panel-main">
        <TimerRing
          remainingSec={remaining}
          totalSec={total}
          tone={ringTone}
          fill={infinite ? 1 : undefined}
          caption={s?.status === 'TIME_EXPIRED' ? 'время истекло' : s?.status === 'PAUSED' ? 'обрыв цепи' : infinite ? 'по часам врача' : s ? undefined : ''}
        />
        <dl className="dash-panel-info">
          <dt>Пациент</dt>
          <dd className="dash-panel-patient">{patient ?? 'не привязан'}</dd>
          <dt>Кабинет</dt>
          <dd>{d.room?.name ?? '—'}</dd>
          {a && !s && (
            <>
              <dt>Процедура</dt>
              <dd>
                {a.procedureNumber} из {a.totalProcedures}
              </dd>
            </>
          )}
          <dt>Статус</dt>
          <dd>
            <span className={badgeClass(view.tone)}>{view.label}</span>
          </dd>
        </dl>
      </div>

      {params && (
        <div className="dash-params">
          <div>
            <span>Ток</span>
            <b>{formatMa(params.currentMa)} мА</b>
          </div>
          <div>
            <span>Диапазон</span>
            <b>{d.remote ? `${d.remote.range} мА` : '—'}</b>
          </div>
          <div>
            <span>Таймер</span>
            <b>{s ? (infinite ? 'по часам врача' : `${Math.round(s.durationSec / 60)} мин`) : '—'}</b>
          </div>
        </div>
      )}

      {s?.status === 'TIME_EXPIRED' && (
        <>
          <p className="dash-panel-note is-red">Время истекло. Подойдите к пациенту, снимите аппарат и подтвердите завершение.</p>
          <button className="btn btn-green dash-wide" disabled={busy} onClick={onConfirm}>
            <Check size={22} /> Подтвердить завершение
          </button>
        </>
      )}

      {(s?.status === 'RUNNING' || s?.status === 'PAUSED') && (
        <div className="dash-panel-buttons">
          <button className="btn btn-danger-outline" disabled={busy} onClick={onStop}>
            <Square size={18} /> {infinite ? 'Завершить' : 'Стоп'}
          </button>
        </div>
      )}

      {!s && (
        <>
          <p className="dash-panel-note">
            {a
              ? d.connectionStatus === 'CONNECTED'
                ? 'Аппарат готов. Время и ток настраиваются кнопками пульта в разделе «Устройства».'
                : 'Сначала подключите аппарат в разделе «Устройства», затем настройте время и подключите пациента.'
              : 'К аппарату не привязан пациент.'}
          </p>
          <button className="btn btn-primary dash-wide" onClick={onOpenDevices}>
            {a ? 'Открыть пульт аппарата' : 'Привязать пациента'}
          </button>
        </>
      )}
    </section>
  );
}
