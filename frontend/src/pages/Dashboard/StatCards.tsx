import { CalendarDays, CheckCircle2, Clock3, PlayCircle, Users } from 'lucide-react';
import type { ReactNode } from 'react';

export interface Stats {
  patients: number | null;
  total: number;
  running: number;
  waiting: number;
  missed: number;
  done: number;
}

interface CardProps {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  hint?: string;
  tone: 'blue' | 'violet' | 'teal' | 'orange' | 'green';
  onClick: () => void;
}

function Card({ icon, value, label, hint, tone, onClick }: CardProps) {
  return (
    <button className={`dash-stat dash-stat-${tone}`} onClick={onClick}>
      <span className="dash-stat-icon">{icon}</span>
      <span className="dash-stat-body">
        <strong>{value}</strong>
        <span className="dash-stat-label">{label}</span>
        {hint && <span className="dash-stat-hint">{hint}</span>}
      </span>
    </button>
  );
}

interface Props {
  stats: Stats;
  isToday: boolean;
  onGo: (path: string) => void;
}

/** Пять карточек с числами. Каждая — кнопка: ведёт в нужный раздел. */
export default function StatCards({ stats, isToday, onGo }: Props) {
  return (
    <div className="dash-stats">
      <Card tone="blue" icon={<Users size={26} />} value={stats.patients ?? '—'} label="Пациентов в базе" onClick={() => onGo('/patients')} />
      <Card
        tone="violet"
        icon={<CalendarDays size={26} />}
        value={stats.total}
        label={isToday ? 'Процедур сегодня' : 'Процедур в этот день'}
        onClick={() => onGo('/schedule')}
      />
      <Card tone="teal" icon={<PlayCircle size={26} />} value={stats.running} label="Идут сейчас" onClick={() => onGo('/devices')} />
      <Card
        tone="orange"
        icon={<Clock3 size={26} />}
        value={stats.waiting}
        label="Ожидают"
        hint={stats.missed > 0 ? `пропущено: ${stats.missed}` : undefined}
        onClick={() => onGo('/schedule')}
      />
      <Card tone="green" icon={<CheckCircle2 size={26} />} value={stats.done} label="Выполнено" onClick={() => onGo('/schedule')} />
    </div>
  );
}
