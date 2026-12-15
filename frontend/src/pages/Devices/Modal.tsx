import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function Modal({ title, onClose, children }: Props) {
  return (
    <div className="dev-overlay" onMouseDown={onClose}>
      <div className="dev-modal card" role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="dev-modal-head">
          <h3>{title}</h3>
          <button className="dev-icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
