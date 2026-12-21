import { formatClock } from './statusMeta';

interface Props {
  remainingSec: number | null; // null — таймер не идёт
  totalSec: number;
  tone: 'blue' | 'orange' | 'red' | 'gray';
  caption?: string;
  /** Если задано — кольцо заполнено на эту долю (0–1), а число в центре просто показывается как есть. Нужно для режима «по часам врача». */
  fill?: number;
}

const R = 64;
const C = 2 * Math.PI * R;

export default function TimerRing({ remainingSec, totalSec, tone, caption, fill }: Props) {
  const fraction = fill ?? (remainingSec !== null && totalSec > 0 ? Math.min(1, remainingSec / totalSec) : 0);
  return (
    <div className={`dev-ring dev-ring-${tone}`}>
      <svg viewBox="0 0 160 160" width="160" height="160" aria-hidden="true">
        <circle className="dev-ring-track" cx="80" cy="80" r={R} />
        <circle
          className="dev-ring-bar"
          cx="80"
          cy="80"
          r={R}
          strokeDasharray={C}
          strokeDashoffset={C * (1 - fraction)}
          transform="rotate(-90 80 80)"
        />
      </svg>
      <div className="dev-ring-text">
        <strong>{remainingSec === null ? '--:--' : formatClock(remainingSec)}</strong>
        <span>{caption ?? (totalSec > 0 ? `из ${formatClock(totalSec)}` : '')}</span>
      </div>
    </div>
  );
}
