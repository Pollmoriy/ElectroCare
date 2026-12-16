import { Settings as Cog } from 'lucide-react';
import type { UserSettings } from './types';

interface Props {
  value: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
}

export default function AppParamsCard({ value, onChange }: Props) {
  return (
    <section className="card set-card">
      <header className="set-card-head">
        <span className="set-icon">
          <Cog size={22} />
        </span>
        <div>
          <h2>Параметры приложения</h2>
          <p>Отображение и работа с расписанием</p>
        </div>
      </header>
      <div className="set-rows">
        <label className="set-field">
          <span>Язык интерфейса</span>
          <select value={value.language} onChange={(e) => onChange({ language: e.target.value })}>
            <option value="ru">Русский</option>
          </select>
        </label>
        <label className="set-field">
          <span>Формат времени</span>
          <select value={value.timeFormat} onChange={(e) => onChange({ timeFormat: e.target.value as '24h' | '12h' })}>
            <option value="24h">24 часа</option>
            <option value="12h">12 часов (AM/PM)</option>
          </select>
        </label>
        <label className="set-field">
          <span>Интервал расписания</span>
          <select value={value.scheduleIntervalMin} onChange={(e) => onChange({ scheduleIntervalMin: Number(e.target.value) as 15 | 30 | 60 })}>
            <option value={15}>15 минут</option>
            <option value={30}>30 минут</option>
            <option value={60}>60 минут</option>
          </select>
        </label>
        <p className="set-hint">Формат времени и интервал применяются на странице «Расписание».</p>
      </div>
    </section>
  );
}
