import { useState } from 'react';
import type { ReactNode } from 'react';
import Modal from './Modal';

interface Props {
  title: string;
  children: ReactNode;
  confirmText: string;
  danger?: boolean;
  /** Выполняет действие. Если выбросит ошибку — текст покажется в окне. */
  onConfirm: () => Promise<void>;
  onClose: () => void;
  /** Если true — кнопка подтверждения недоступна (например, пациента нельзя удалить). */
  blocked?: boolean;
}

/** Окно подтверждения опасного действия (удаление, прекращение курса). */
export default function ConfirmModal({ title, children, confirmText, danger, onConfirm, onClose, blocked }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось выполнить действие');
      setBusy(false);
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      width={500}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={run} disabled={busy || blocked}>
            {busy ? 'Подождите…' : confirmText}
          </button>
        </>
      }
    >
      {error && <div className="pat-banner pat-banner-error">{error}</div>}
      {children}
    </Modal>
  );
}
