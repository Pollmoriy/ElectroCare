import { Cloud, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { settingsApi } from './settingsApi';
import type { BackupResult } from './types';

interface Props {
  lastBackupAt: string | null;
  folder: string;
  onDone: (r: BackupResult) => void;
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function BackupCard({ lastBackupAt, folder, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BackupResult | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await settingsApi.backup();
      setResult(r);
      onDone(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось создать копию');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card set-card">
      <header className="set-card-head">
        <span className="set-icon">
          <Cloud size={22} />
        </span>
        <div>
          <h2>Резервное копирование</h2>
          <p>Сохраняет пациентов, курсы, расписание и историю процедур в один файл</p>
        </div>
      </header>
      <p className="set-line">
        Последнее копирование: <b>{lastBackupAt ? formatWhen(lastBackupAt) : 'ещё не создавалось'}</b>
      </p>
      <button className="btn set-wide-btn" onClick={create} disabled={busy}>
        {busy ? 'Создание копии…' : 'Создать копию'}
      </button>
      {result && (
        <div className="set-ok" role="status">
          <CheckCircle2 size={18} />
          <span>
            Копия создана ({result.records} записей). Файл: <b>{result.fileName}</b>
            <small>Папка: {result.folder}</small>
          </span>
        </div>
      )}
      {!result && <p className="set-hint">Файлы сохраняются в папку: {folder}</p>}
      {error && (
        <div className="set-error" role="alert">
          {error}
        </div>
      )}
    </section>
  );
}
