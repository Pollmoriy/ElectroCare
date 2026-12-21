import { Plus } from 'lucide-react';
import { badgeClass, deviceView, formatClock, isInfinite, patientOf } from './format';
import { remainingNow } from './useDashboard';
import type { DeviceItem } from './types';

interface Props {
  items: DeviceItem[];
  now: number;
  selectedId: number | null;
  onSelect: (id: number) => void;
  onAdd: () => void;
}

/** Короткий список всех аппаратов: нажмите на строку — панель управления сверху переключится на него. */
export default function DeviceMiniList({ items, now, selectedId, onSelect, onAdd }: Props) {
  return (
    <section className="card dash-block">
      <div className="dash-block-head">
        <h2>Устройства</h2>
        <button className="dash-link" onClick={onAdd}>
          Добавить <Plus size={18} />
        </button>
      </div>
      {items.length === 0 ? (
        <div className="dash-empty">
          <p>Устройств пока нет.</p>
          <button className="btn btn-primary" onClick={onAdd}>
            Добавить устройство
          </button>
        </div>
      ) : (
        <ul className="dash-devlist">
          {items.map((item) => {
            const d = item.device;
            const v = deviceView(d);
            const s = d.session;
            const patient = patientOf(d);
            return (
              <li key={d.id}>
                <button className={d.id === selectedId ? 'is-selected' : undefined} onClick={() => onSelect(d.id)}>
                  <span className="dash-devlist-text">
                    <b>{d.code}</b>
                    <span className="dash-sub">
                      {d.room?.name ?? 'Кабинет не указан'}
                      {patient ? ` · ${patient}` : ' · свободно'}
                    </span>
                  </span>
                  <span className="dash-devlist-state">
                    <span className={badgeClass(v.tone)}>{v.label}</span>
                    {s && (s.status === 'RUNNING' || s.status === 'PAUSED') && (
                      <span className="dash-clock-sm">
                        {isInfinite(s) ? `${formatClock(s.durationSec - remainingNow(item, now))} · по часам врача` : formatClock(remainingNow(item, now))}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
