import { Lock } from 'lucide-react';
import type { SettingsData } from './types';
import './LimitsCard.css';

interface Props {
  data: SettingsData;
  onSaved?: (d: SettingsData) => void; // оставлено для совместимости: значения не редактируются
}

const show = (n: number) => String(n).replace('.', ',');

/** Возможности прибора. Значения зафиксированы — они заложены в сам аппарат и в приложении не меняются. */
export default function LimitsCard({ data }: Props) {
  const l = data.limits;
  return (
    <section className="card set-card set-limits">
      <header className="set-card-head">
        <span className="set-icon">
          <Lock size={22} />
        </span>
        <div>
          <h2>Возможности прибора</h2>
          <p>Эти значения заложены в сам аппарат и не меняются</p>
        </div>
      </header>

      <dl className="set-spec">
        <div>
          <dt>Ток</dt>
          <dd>
            от {show(l.minCurrentMa)} до {show(l.maxCurrentMa)} мА
            <small>Диапазон 5 мА — шаг 0,02 мА · Диапазон 50 мА — шаг 0,2 мА</small>
          </dd>
        </div>
        <div>
          <dt>Время процедуры</dt>
          <dd>
            10, 15, 20, 25 или 30 минут
            <small>Или режим «по часам врача» — без таймера, процедуру заканчивает врач</small>
          </dd>
        </div>
        <div>
          <dt>Запись в расписании</dt>
          <dd>
            30 минут
            <small>Врач длительность не выбирает</small>
          </dd>
        </div>
      </dl>
    </section>
  );
}
