import { Search } from 'lucide-react';
import vytok from '../../assets/vytok.png';
import { deviceView, formatClock } from './statusMeta';
import { remainingNow, type DeviceItem } from './useDevices';

interface Props {
  items: DeviceItem[];
  now: number;
  selectedId: number | null;
  connectingIds: Set<number>;
  query: string;
  onQuery: (q: string) => void;
  onSelect: (id: number) => void;
}

export default function DeviceList({ items, now, selectedId, connectingIds, query, onQuery, onSelect }: Props) {
  return (
    <div className="dev-list">
      <label className="dev-search">
        <Search size={16} />
        <input
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Поиск устройств…"
          aria-label="Поиск устройств"
        />
      </label>

      {items.length === 0 && <div className="dev-empty">Ничего не найдено</div>}

      {items.map((item) => {
        const { device } = item;
        const view = deviceView(device, connectingIds.has(device.id));
        const patient = device.session?.patient ?? device.assignment?.patient;
        return (
          <button
            key={device.id}
            className={`card dev-item${device.id === selectedId ? ' is-selected' : ''}`}
            onClick={() => onSelect(device.id)}
          >
            <img className="dev-thumb" src={vytok} alt="" />
            <div className="dev-item-body">
              <div className="dev-item-top">
                <span className="dev-item-name">{device.name}</span>
                <span className={`badge badge-${view.tone}`}>{view.label}</span>
              </div>
              <div className="dev-item-sub">
                {device.code} · {device.room?.name ?? 'Без кабинета'}
              </div>
              <div className="dev-item-sub">
                {patient ? `Пациент: ${patient.shortName}` : 'Свободно'}
                {device.session && (device.session.status === 'RUNNING' || device.session.status === 'PAUSED') && (
                  <span className="dev-item-time"> · {formatClock(remainingNow(item, now))}</span>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
