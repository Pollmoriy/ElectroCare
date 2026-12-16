import { BellRing, Check } from 'lucide-react';
import type { DeviceItem } from './types';

interface Props {
  expired: DeviceItem[];
  busy: boolean;
  onConfirm: (item: DeviceItem) => void;
  onSelect: (item: DeviceItem) => void;
}

/**
 * Самое важное на экране: у кого закончилось время. Пока врач не подтвердит завершение,
 * процедура не засчитывается в курс (раздел 5 ТЗ) — поэтому кнопка подтверждения тут же, под рукой.
 */
export default function AttentionBanner({ expired, busy, onConfirm, onSelect }: Props) {
  if (expired.length === 0) return null;
  return (
    <div className="dash-attn" role="alert">
      <div className="dash-attn-title">
        <BellRing size={22} />
        {expired.length === 1 ? 'Время процедуры истекло' : `Время процедур истекло: ${expired.length}`}
        <span>Подойдите к пациенту, снимите аппарат и подтвердите завершение</span>
      </div>
      <ul>
        {expired.map((i) => (
          <li key={i.device.id}>
            <button className="dash-attn-who" onClick={() => onSelect(i)}>
              <b>{i.device.session?.patient.shortName}</b>
              <span>
                {i.device.room?.name ?? 'Кабинет не указан'} · {i.device.code}
              </span>
            </button>
            <button className="btn btn-green" disabled={busy} onClick={() => onConfirm(i)}>
              <Check size={20} /> Подтвердить завершение
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
