import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

/** Окно поверх страницы. Закрывается по Esc и по клику на тёмный фон. */
export default function Modal({ title, onClose, children, footer, width = 560 }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="pat-overlay" onMouseDown={onClose}>
      <div
        className="pat-modal"
        style={{ width }}
        role="dialog"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="pat-modal-head">
          <h3>{title}</h3>
          <button className="pat-icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>
        <div className="pat-modal-body">{children}</div>
        {footer && <div className="pat-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
