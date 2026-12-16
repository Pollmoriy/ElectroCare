import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Окно подтверждения поверх страницы. Закрывается по Esc и клику на фон. */
export default function Modal({ title, onClose, children, footer }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="dash-overlay" onMouseDown={onClose}>
      <div className="dash-modal" role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="dash-modal-head">
          <h3>{title}</h3>
          <button className="dash-icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>
        <div className="dash-modal-body">{children}</div>
        {footer && <div className="dash-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
