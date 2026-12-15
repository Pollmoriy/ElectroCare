import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Окно поверх страницы. Закрывается по Esc, по крестику и по клику вне окна. */
export default function ScheduleModal({ title, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sch-overlay" onMouseDown={onClose}>
      <div className="sch-modal card" role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sch-modal-head">
          <h3>{title}</h3>
          <button className="sch-icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
