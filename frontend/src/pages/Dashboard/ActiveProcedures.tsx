import { ArrowRight, Check } from 'lucide-react';
import { badgeClass, deviceView, formatClock, isInfinite, paramsOf, paramsShort, patientOf } from './format';
import { remainingNow } from './useDashboard';
import type { DeviceItem } from './types';

interface Props {
  items: DeviceItem[]; // уже отсортированы: самые срочные сверху
  now: number;
  selectedId: number | null;
  busy: boolean;
  onSelect: (id: number) => void;
  onPause?: (item: DeviceItem) => void; // у прибора нет паузы — свойства оставлены, чтобы не менять главную страницу
  onResume?: (item: DeviceItem) => void;
  onConfirm: (item: DeviceItem) => void;
  onOpenDevices: () => void;
}

function Remaining({ item, now }: { item: DeviceItem; now: number }) {
  const s = item.device.session;
  if (!s) return <span className="dash-muted">—:—</span>;
  if (s.status === 'TIME_EXPIRED') return <span className="dash-clock is-red">00:00</span>;
  const cls = s.status === 'PAUSED' ? 'dash-clock is-orange' : 'dash-clock';
  if (isInfinite(s)) {
    // «по часам врача»: таймера нет — показываем, сколько уже идёт процедура
    return (
      <span className={cls}>
        {formatClock(s.durationSec - remainingNow(item, now))} <small className="dash-muted">прошло</small>
      </span>
    );
  }
  return <span className={cls}>{formatClock(remainingNow(item, now))}</span>;
}

export default function ActiveProcedures({
  items, now, selectedId, busy, onSelect, onConfirm, onOpenDevices,
}: Props) {
  return (
    <section className="card dash-block">
      <div className="dash-block-head">
        <h2>
          <span className="dash-live-dot" /> Активные процедуры
        </h2>
        <button className="dash-link" onClick={onOpenDevices}>
          Все устройства <ArrowRight size={18} />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="dash-empty">
          <p>Сейчас нет активных процедур.</p>
          <p className="dash-muted">
            Чтобы начать, привяжите пациента к аппарату и запустите процедуру в разделе «Устройства».
          </p>
          <button className="btn btn-primary" onClick={onOpenDevices}>
            Перейти к устройствам
          </button>
        </div>
      ) : (
        <table className="dash-table">
          <thead>
            <tr>
              <th>Пациент</th>
              <th>Параметры</th>
              <th>Осталось</th>
              <th>Статус</th>
              <th aria-label="Действие" />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const d = item.device;
              const view = deviceView(d);
              const p = paramsOf(d);
              const st = d.session?.status;
              return (
                <tr
                  key={d.id}
                  className={`dash-row${d.id === selectedId ? ' is-selected' : ''}${st === 'TIME_EXPIRED' ? ' is-alert' : ''}`}
                  onClick={() => onSelect(d.id)}
                >
                  <td>
                    <div className="dash-name">{patientOf(d)}</div>
                    <div className="dash-sub">
                      {d.room?.name ?? 'Кабинет не указан'} · {d.code}
                    </div>
                  </td>
                  <td className="dash-nowrap">{p ? paramsShort(p) : '—'}</td>
                  <td>
                    <Remaining item={item} now={now} />
                  </td>
                  <td>
                    <span className={badgeClass(view.tone)}>{view.label}</span>
                  </td>
                  <td className="dash-actions" onClick={(e) => e.stopPropagation()}>
                    {(st === 'RUNNING' || st === 'PAUSED') && (
                      <button className="dash-icon-btn is-round" title="Открыть пульт аппарата" aria-label="Открыть пульт аппарата" onClick={onOpenDevices}>
                        <ArrowRight size={20} />
                      </button>
                    )}
                    {st === 'TIME_EXPIRED' && (
                      <button className="dash-icon-btn is-round is-green" title="Подтвердить завершение" aria-label="Подтвердить завершение" disabled={busy} onClick={() => onConfirm(item)}>
                        <Check size={20} />
                      </button>
                    )}
                    {!st && (
                      <button className="dash-icon-btn is-round" title="Запустить в разделе «Устройства»" aria-label="Открыть устройства" onClick={onOpenDevices}>
                        <ArrowRight size={20} />
                      </button>
                    )}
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
