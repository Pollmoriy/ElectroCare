import { formatClock } from './format';

interface Props {
  remainingSec: number | null; // null — таймер не идёт
  totalSec: number;
  tone: 'blue' | 'orange' | 'red' | 'gray';
  caption?: string;
  fill?: number; // если задано — кольцо заполнено на эту долю (0–1); для режима «по часам врача»
}

const R = 62;
const C = 2 * Math.PI * R;

/** Круговой таймер: в центре оставшееся время, по кругу — доля оставшегося. */
export default function TimerRing({ remainingSec, totalSec, tone, caption, fill }: Props) {
  const fraction = fill ?? (remainingSec !== null && totalSec > 0 ? Math.min(1, remainingSec / totalSec) : 0);
  return (
    <div className={`dash-ring dash-ring-${tone}`}>
      <svg viewBox="0 0 160 160" width="150" height="150" aria-hidden="true">
        <circle className="dash-ring-track" cx="80" cy="80" r={R} />
        <circle
          className="dash-ring-bar"
          cx="80"
          cy="80"
          r={R}
          strokeDasharray={C}
          strokeDashoffset={C * (1 - fraction)}
          transform="rotate(-90 80 80)"
        />
      </svg>
      <div className="dash-ring-text">
        <strong>{remainingSec === null ? '--:--' : formatClock(remainingSec)}</strong>
        <span>{caption ?? (totalSec > 0 ? `из ${formatClock(totalSec)}` : '')}</span>
      </div>
    </div>
  );
}
